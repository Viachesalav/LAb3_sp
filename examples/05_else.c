#include <stdio.h>

int main(void) {
    int x = 1, y = 0;
    if (x)
        if (y) printf("%d\n", 1);
        else printf("%d\n", 2);
    return 0;
}
