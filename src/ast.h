#ifndef MINIC_AST_H
#define MINIC_AST_H
#include <stdio.h>
#include <stddef.h>

/* Один запуск обробляє один файл. Усі вузли належать спільному пулу. */
#define MAX_INPUT 32768
typedef struct Node {
    int id, line, col;
    const char *kind, *value;
    struct Node *first, *last, *next;
} Node;

extern Node *root;
Node *make_node(const char *kind, const char *value, int line, int col);
Node *append(Node *parent, Node *child);
const char *save_text(const char *text);
void record_token(const char *type, const char *lexeme, int line, int col);
void fail_at(const char *phase, int line, int col, const char *message);
int trace_printf(FILE *stream, const char *format, ...);
void scan_source(const char *source);
void close_scanner(void);
int yylex(void);
void yyerror(const char *message);
#endif
