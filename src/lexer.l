%option noyywrap nounput noinput never-interactive nodefault
%x COMMENT
%{
#include "ast.h"
#include "parser.h"
#include <string.h>

static int line = 1, col = 1, comment_line, comment_col;

/* Позиція початку лексеми відома до того, як пропустимо її текст. */
static void locate(const char *s) {
    yylloc.first_line = line;
    yylloc.first_column = col;
    for (; *s; ++s) {
        yylloc.last_line = line;
        yylloc.last_column = col;
        if (*s == '\n') { ++line; col = 1; }
        else if (((unsigned char)*s & 0xc0) != 0x80) ++col;
    }
}
#define YY_USER_ACTION locate(yytext);
#define TOKEN(t) do { record_token(#t, yytext, yylloc.first_line, yylloc.first_column); return t; } while (0)
#define BAD(msg) do { fail_at("lex", yylloc.first_line, yylloc.first_column, msg); return YYerror; } while (0)
%}
ID [a-zA-Z_][a-zA-Z0-9_]*
%%
[ \t\r\n\f\v]+                         ;
"//"[^\n]*                             ;
"/*"                                   { comment_line = yylloc.first_line; comment_col = yylloc.first_column; BEGIN(COMMENT); }
<COMMENT>"*/"                          BEGIN(INITIAL);
<COMMENT>[^*\n]+                       ;
<COMMENT>"*"|\n                        ;
<COMMENT><<EOF>>                       { fail_at("lex",comment_line,comment_col,"Незакритий коментар /* … */"); return YYerror; }
^[ \t]*#[ \t]*include[ \t]*<stdio\.h>[ \t]*\r?$  TOKEN(STDIO);
"int"                                  TOKEN(INT);
"void"                                 TOKEN(VOID);
"if"                                   TOKEN(IF);
"else"                                 TOKEN(ELSE);
"while"                                TOKEN(WHILE);
"for"                                  TOKEN(FOR);
"break"                                TOKEN(BREAK);
"continue"                             TOKEN(CONTINUE);
"return"                               TOKEN(RETURN);
"printf"                               TOKEN(PRINTF);
\"%d\\n\"                              TOKEN(FORMAT);
"=="                                   TOKEN(EQ);
"!="                                   TOKEN(NE);
">="                                   TOKEN(GE);
"<="                                   TOKEN(LE);
"&&"                                   TOKEN(AND);
"||"                                   TOKEN(OR);
"++"                                   TOKEN(INC);
"--"                                   TOKEN(DEC);
"+="                                   TOKEN(ADDSET);
"-="                                   TOKEN(SUBSET);
"*="                                   TOKEN(MULSET);
"/="                                   TOKEN(DIVSET);
"%="                                   TOKEN(MODSET);
[0-9]+{ID}                             BAD("Некоректний числовий літерал");
0[0-9]+                                BAD("Підтримуються лише десяткові числа без початкових нулів");
0|[1-9][0-9]*                         { yylval.text = save_text(yytext); TOKEN(NUMBER); }
{ID}                                   {
    static const char *reserved[] = {"auto","case","char","const","default","do","double","enum",
        "extern","float","goto","inline","long","register","restrict","short","signed","sizeof",
        "static","struct","switch","typedef","union","unsigned","volatile","_Alignas","_Alignof",
        "_Atomic","_Bool","_Complex","_Generic","_Imaginary","_Noreturn","_Static_assert","_Thread_local",NULL};
    for (int i=0; reserved[i]; i++) if (!strcmp(reserved[i],yytext)) BAD("Це ключове слово C поза підмножиною MiniC");
    yylval.text = save_text(yytext); TOKEN(IDENT);
}
[(){};,=+*/%<>!-]                      { record_token(yytext,yytext,yylloc.first_line,yylloc.first_column); return yytext[0]; }
\"                                     BAD("Дозволено лише формат \"%d\\n\" у printf");
.                                      BAD("Недопустимий символ у MiniC");
<<EOF>>                                { yylloc.first_line=line; yylloc.first_column=col; return 0; }
%%
void scan_source(const char *source) {
    line = col = 1;
    BEGIN(INITIAL);
    yy_scan_string(source);
}
void close_scanner(void) { yylex_destroy(); }
