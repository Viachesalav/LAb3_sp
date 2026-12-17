.PHONY: all native web test demo clean
CC ?= cc
ZIG ?= python3 -m ziglang
CFLAGS ?= -std=c11 -Wall -Wextra -O2
SOURCES = build/parser.c build/lexer.c src/ast.c
HEADERS = build/parser.h src/ast.h
all: native web
native: build/minic
web: dist/MiniC.html

build dist:
	mkdir -p $@

build/parser.c build/parser.h build/parser.output &: src/parser.y | build
	LC_ALL=C bison -Wall -Werror --report=state,solved -d -o build/parser.c $<

build/lexer.c: src/lexer.l build/parser.h | build
	flex -o $@ $<

build/minic: $(SOURCES) $(HEADERS)
	$(CC) $(CFLAGS) -Isrc -Ibuild $(SOURCES) -o $@

build/minic.wasm: $(SOURCES) $(HEADERS)
	$(ZIG) cc -target wasm32-wasi -mexec-model=reactor -O2 -g0 -Wl,--strip-all -Isrc -Ibuild \
		$(SOURCES) -Wl,--export=input_ptr -Wl,--export=analyze -o $@

dist/MiniC.html: build/minic.wasm build/parser.output web/* examples/*.c tools/bundle.py | dist
	python3 tools/bundle.py

test: all
	node tests/test.js

demo: native
	node cli.js examples/01_priority.c

clean:
	rm -rf build dist

.PHONY: conflicts
conflicts: | build
	LC_ALL=C bison -Wcounterexamples -o build/sr.c docs/shift-reduce.y
	LC_ALL=C bison -Wcounterexamples -o build/rr.c docs/reduce-reduce.y
