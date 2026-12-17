%code requires {
    #include "ast.h"
}
%code top {
    #include "ast.h"
    #define YYFPRINTF trace_printf
}
%code {
    #define AT(k, v, loc) make_node(k, v, (loc).first_line, (loc).first_column)
    #define ONE(k, v, loc, a) append(AT(k, v, loc), a)
    #define TWO(k, v, loc, a, b) append(ONE(k, v, loc, a), b)
    #define THREE(k, v, loc, a, b, c) append(TWO(k, v, loc, a, b), c)
}

%define lr.type lalr
%define parse.error detailed
%define parse.lac full
%define parse.trace
%locations
%expect 0
%union { const char *text; Node *node; }
%token <text> IDENT "identifier" NUMBER "number"
%token STDIO "#include <stdio.h>" INT "int" VOID "void" IF "if" ELSE "else"
%token WHILE "while" FOR "for" BREAK "break" CONTINUE "continue" RETURN "return"
%token PRINTF "printf" FORMAT "format"
%token EQ "==" NE "!=" GE ">=" LE "<=" AND "&&" OR "||"
%token INC "++" DEC "--" ADDSET "+=" SUBSET "-=" MULSET "*=" DIVSET "/=" MODSET "%="
%type <node> functions function params param_list block items statement decl binding
%type <node> expr update init_opt test_opt step_opt call args arg_list
%type <text> assign_op

/* Пріоритет зростає згори вниз. ELSE приєднується до найближчого IF. */
%precedence IF_ONLY
%precedence ELSE
%left OR
%left AND
%left EQ NE
%left '<' '>' LE GE
%left '+' '-'
%left '*' '/' '%'
%precedence UNARY
%start unit
%%
unit
    : functions       { root = $1; }
    | STDIO functions { root = $2; }
    ;
functions
    : function           { $$ = ONE("Program", "", @1, $1); }
    | functions function { $$ = append($1, $2); }
    ;
function
    : INT IDENT '(' params ')' block { $$ = TWO("Function", $2, @2, $4, $6); }
    ;
params
    : %empty     { $$ = AT("Params", "", @$); }
    | VOID       { $$ = AT("Params", "", @1); }
    | param_list { $$ = $1; }
    ;
param_list
    : INT IDENT                { Node *p = AT("Param", $2, @2); $$ = ONE("Params", "", @1, p); }
    | param_list ',' INT IDENT { $$ = append($1, AT("Param", $4, @4)); }
    ;
block
    : '{' items '}' { $$ = $2; $$->line = @1.first_line; $$->col = @1.first_column; }
    ;
items
    : %empty          { $$ = AT("Block", "", @$); }
    | items decl ';'  { $$ = append($1, $2); }
    | items statement { $$ = append($1, $2); }
    ;
decl
    : INT binding      { $$ = ONE("Decl", "int", @1, $2); }
    | decl ',' binding { $$ = append($1, $3); }
    ;
binding
    : IDENT          { $$ = AT("Var", $1, @1); }
    | IDENT '=' expr { $$ = ONE("Var", $1, @1, $3); }
    ;
statement
    : block                                  { $$ = $1; }
    | ';'                                    { $$ = AT("Empty", "", @1); }
    | update ';'                             { $$ = $1; }
    | RETURN expr ';'                        { $$ = ONE("Return", "", @1, $2); }
    | PRINTF '(' FORMAT ',' expr ')' ';'    { $$ = ONE("Print", "printf", @1, $5); }
    | IF '(' expr ')' statement %prec IF_ONLY { $$ = TWO("If", "", @1, $3, $5); }
    | IF '(' expr ')' statement ELSE statement { $$ = THREE("If", "", @1, $3, $5, $7); }
    | WHILE '(' expr ')' statement           { $$ = TWO("While", "", @1, $3, $5); }
    | FOR '(' init_opt ';' test_opt ';' step_opt ')' statement
          { $$ = append(THREE("For", "", @1, $3, $5, $7), $9); }
    | BREAK ';'                              { $$ = AT("Break", "", @1); }
    | CONTINUE ';'                           { $$ = AT("Continue", "", @1); }
    ;
init_opt : step_opt { $$ = $1; } | decl { $$ = $1; } ;
test_opt : %empty { $$ = AT("Number", "1", @$); } | expr { $$ = $1; } ;
step_opt : %empty { $$ = AT("Empty", "", @$); } | update { $$ = $1; } ;
update
    : IDENT assign_op expr { Node *id = AT("Name", $1, @1); $$ = TWO("Assign", $2, @2, id, $3); }
    | IDENT INC { Node *id = AT("Name", $1, @1); $$ = ONE("Update", "++", @2, id); }
    | IDENT DEC { Node *id = AT("Name", $1, @1); $$ = ONE("Update", "--", @2, id); }
    | INC IDENT { Node *id = AT("Name", $2, @2); $$ = ONE("Update", "++", @1, id); }
    | DEC IDENT { Node *id = AT("Name", $2, @2); $$ = ONE("Update", "--", @1, id); }
    | call      { $$ = $1; }
    ;
assign_op
    : '='    { $$ = "=";  } | ADDSET { $$ = "+="; } | SUBSET { $$ = "-="; }
    | MULSET { $$ = "*="; } | DIVSET { $$ = "/="; } | MODSET { $$ = "%="; }
    ;
call
    : IDENT '(' args ')' { $$ = $3; $$->value = $1; $$->line = @1.first_line; $$->col = @1.first_column; }
    ;
args
    : %empty   { $$ = AT("Call", "", @$); }
    | arg_list { $$ = $1; }
    ;
arg_list
    : expr              { $$ = ONE("Call", "", @1, $1); }
    | arg_list ',' expr { $$ = append($1, $3); }
    ;
expr
    : NUMBER          { $$ = AT("Number", $1, @1); }
    | IDENT           { $$ = AT("Name", $1, @1); }
    | call            { $$ = $1; }
    | '(' expr ')'    { $$ = $2; }
    | expr '+' expr   { $$ = TWO("Binary", "+", @2, $1, $3); }
    | expr '-' expr   { $$ = TWO("Binary", "-", @2, $1, $3); }
    | expr '*' expr   { $$ = TWO("Binary", "*", @2, $1, $3); }
    | expr '/' expr   { $$ = TWO("Binary", "/", @2, $1, $3); }
    | expr '%' expr   { $$ = TWO("Binary", "%", @2, $1, $3); }
    | expr '<' expr   { $$ = TWO("Binary", "<", @2, $1, $3); }
    | expr '>' expr   { $$ = TWO("Binary", ">", @2, $1, $3); }
    | expr LE expr    { $$ = TWO("Binary", "<=", @2, $1, $3); }
    | expr GE expr    { $$ = TWO("Binary", ">=", @2, $1, $3); }
    | expr EQ expr    { $$ = TWO("Binary", "==", @2, $1, $3); }
    | expr NE expr    { $$ = TWO("Binary", "!=", @2, $1, $3); }
    | expr AND expr   { $$ = TWO("Binary", "&&", @2, $1, $3); }
    | expr OR expr    { $$ = TWO("Binary", "||", @2, $1, $3); }
    | '-' expr %prec UNARY { $$ = ONE("Unary", "-", @1, $2); }
    | '+' expr %prec UNARY { $$ = ONE("Unary", "+", @1, $2); }
    | '!' expr %prec UNARY { $$ = ONE("Unary", "!", @1, $2); }
    ;
%%
void yyerror(const char *message) {
    fail_at("syntax", yylloc.first_line, yylloc.first_column, message);
}
