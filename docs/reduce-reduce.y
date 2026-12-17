/* Два однакові шляхи розпізнавання ID. Не входить у MiniC. */
%token ID
%%
start: variable | argument ;
variable: ID ;
argument: ID ;
%%
