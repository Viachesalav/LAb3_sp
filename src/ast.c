#include "ast.h"
#include "parser.h"
#include <stdarg.h>
#include <string.h>

/* Упаковані записи: діти мають індекси. Навіть для довгого ланцюга
   додавань виведення JSON не витрачає стек на рекурсію. */
#define CAP 8192
typedef struct { const char *type, *text; int line, col; } Token;
static Node nodes[CAP], overflow;
static Token tokens[MAX_INPUT];
static char pool[MAX_INPUT * 3 + 1], source[MAX_INPUT + 2];
static char json[4 * 1024 * 1024], trace[128 * 1024], error[1024];
static size_t used, pos, trace_size;
static int count, n_tokens, err_line, err_col;
static const char *err_phase;
Node *root;

void fail_at(const char *phase, int line, int col, const char *message) {
    if (err_phase) return; /* зберігаємо першу причину */
    err_phase = phase;
    err_line = line;
    err_col = col;
    snprintf(error, sizeof error, "%s", message);
}

const char *save_text(const char *s) {
    size_t len = strlen(s) + 1;
    if (used + len > sizeof pool) {
        fail_at("limit", 1, 1, "Перевищено розмір пулу лексем");
        return "";
    }
    char *copy = pool + used;
    memcpy(copy, s, len);
    used += len;
    return copy;
}

void record_token(const char *type, const char *lexeme, int line, int col) {
    const char *value = save_text(lexeme);
    if (n_tokens < MAX_INPUT)
        tokens[n_tokens++] = (Token){type == lexeme ? value : type, value, line, col};
}

Node *make_node(const char *kind, const char *value, int line, int col) {
    if (count >= CAP) {
        fail_at("limit", line, col, "Забагато вузлів AST");
        return &overflow;
    }
    Node *p = &nodes[count];
    *p = (Node){count, line, col, kind, value, NULL, NULL, NULL};
    count++;
    return p;
}
Node *append(Node *parent, Node *child) {
    if (err_phase) return parent;
    if (parent->last) parent->last->next = child;
    else parent->first = child;
    parent->last = child;
    return parent;
}

/* Справжній відлагоджувальний потік Bison, обмежений 128 КіБ. */
int trace_printf(FILE *stream, const char *format, ...) {
    (void)stream;
    if (trace_size >= sizeof trace-1) return 0;
    va_list ap;
    va_start(ap, format);
    int n = vsnprintf(trace+trace_size, sizeof trace-trace_size, format, ap);
    va_end(ap);
    if (n > 0) trace_size += (size_t)n;
    return n;
}
static void out(const char *fmt, ...) {
    if (pos >= sizeof json) return;
    va_list ap;
    va_start(ap, fmt);
    int n = vsnprintf(json+pos, sizeof json-pos, fmt, ap);
    va_end(ap);
    if (n > 0) pos += (size_t)n;
}
static void quoted(const char *s) {
    out("\"");
    for (; *s && pos < sizeof json-2; ++s) {
        if (*s == '"' || *s == '\\') json[pos++] = '\\';
        if (*s == '\n') out("\\n");
        else if ((unsigned char)*s < 32) out("\\u%04x", (unsigned char)*s);
        else json[pos++] = *s;
    }
    out("\"");
}

static const char *serialize(void) {
    out("{\"error\":");
    if (err_phase) {
        out("{\"phase\":\"%s\",\"line\":%d,\"col\":%d,\"message\":", err_phase, err_line, err_col);
        quoted(error); out("}");
    } else out("null");
    out(",\"tokens\":[");
    for (int i=0; i<n_tokens; ++i) {
        Token t = tokens[i];
        out("%s{\"type\":", i ? "," : ""); quoted(t.type);
        out(",\"text\":"); quoted(t.text);
        out(",\"line\":%d,\"col\":%d}", t.line, t.col);
    }
    out("],\"root\":%d,\"nodes\":[", err_phase || !root ? -1 : root->id);
    for (int i=0; !err_phase && i<count; ++i) {
        Node n = nodes[i];
        out("%s{\"id\":%d,\"kind\":\"%s\",\"value\":", i ? "," : "", i, n.kind);
        quoted(n.value);
        out(",\"line\":%d,\"col\":%d,\"children\":[", n.line, n.col);
        for (Node *p=n.first; p; p=p->next) out("%s%d", p==n.first ? "" : ",", p->id);
        out("]}");
    }
    out("],\"truncated\":%s,\"trace\":", trace_size>=sizeof trace-1 ? "true" : "false");
    quoted(trace); out("}");
    if (pos >= sizeof json-1)
        return "{\"error\":{\"phase\":\"limit\",\"line\":1,\"col\":1,\"message\":\"Output limit\"}}";
    return json;
}

/* Два експорти WebAssembly. Вхід і відповідь завершено нульовим байтом. */
char *input_ptr(void) { return source; }
const char *analyze(int length) {
    used = pos = trace_size = 0;
    count = n_tokens = 0;
    trace[0] = 0;
    root = NULL;
    err_phase = NULL;
    if (length < 0 || length > MAX_INPUT || memchr(source, 0, (size_t)length)) {
        fail_at("limit", 1, 1, "Максимум 32 КіБ тексту без нульового байта");
    } else {
        source[length] = 0;
        scan_source(source);
        yydebug = 1;
        int status = yyparse();
        if (status && !err_phase) fail_at("syntax", 1, 1, "Помилка розбору");
        close_scanner();
    }
    return serialize();
}
#ifndef __wasm__
int main(void) {
    int n = (int)fread(source, 1, MAX_INPUT+1, stdin);
    if (ferror(stdin)) return 2;
    puts(analyze(n));
    return err_phase ? 1 : 0;
}
#endif
