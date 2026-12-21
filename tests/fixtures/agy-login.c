// Record only the sequence of simulated login operations in the test profile.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

int main(int argc, char **argv) {
    if (argc != 3 || strcmp(argv[1], "login") || !getenv("HOME") ||
        strcmp(getenv("HOME"), "/tmp/profile") || access("/bin/sh", F_OK) == 0)
        return 1;
    int status = !strcmp(argv[2], "--status");
    if (status ? (!VERIFY || access("/tmp/profile/marker", F_OK))
               : (strcmp(argv[2], "--no-browser") || !isatty(STDIN_FILENO)))
        return 1;
    FILE *marker = fopen("/tmp/profile/marker", status ? "a" : "wx");
    if (!marker) return 1;
    fputs(status ? "status\n" : "login\n", marker);
    return fclose(marker) != 0;
}
