// Test-only CLI. No network, interpreter, credentials or external libraries beyond libc.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <poll.h>

int main(int argc, char **argv) {
    if (argc < 2 || !getenv("HOME") || strcmp(getenv("HOME"), "/tmp/profile") ||
        access("/bin/sh", F_OK) == 0 || access("/tmp/profile/.gemini/config/marker", F_OK) == 0)
        return 1;
#ifdef STRICT_CHAT
    if (!strcmp(argv[1], "--version")) return puts("1.6.3") < 0;
#else
    if (!strcmp(argv[1], "--version")) return puts("0.0.0") < 0;
#endif
    if (!strcmp(argv[1], "login")) return argc != 3 || strcmp(argv[2], "--status");
    if (!strcmp(argv[1], "models"))
        return puts("gemini-helium-high\tGemini Helium (High)\ngemini-4-hydrogen-low\tGemini Hydrogen (Low)") < 0;
    if (!strcmp(argv[1], "usage"))
        return puts("{\"command\":{\"name\":\"usage\",\"data\":{\"groups\":[{\"name\":\"Gemini Models\",\"buckets\":[{\"name\":\"Weekly\",\"remaining_fraction\":0.7}]}]}}}") < 0;
#ifdef STRICT_CHAT
    if (argc < 6 || strcmp(argv[4], "--settings") ||
        !strstr(argv[5], "\"toolPermission\":\"strict\"") ||
        !strstr(argv[5], "\"allowNonWorkspaceAccess\":false") ||
        !strstr(argv[5], "\"deny\":[\"read_file(*)\",\"write_file(*)\",\"read_url(*)\",\"execute_url(*)\",\"download_url(*)\",\"command(*)\",\"unsandboxed(*)\",\"mcp(*)\"]")) return 7;
    for (int i = 4; i < argc - 2; ++i) argv[i] = argv[i+2];
    argc -= 2;
#endif
    const char *args[] = {"--no-server", "--sandbox", "--disable-slash-commands",
        "--agent", "relay", "--model", NULL, "--input-format", "stream-json",
        "--output-format", "stream-json", "--print-timeout", "90s"};
    if (argc != 1 + sizeof(args)/sizeof(*args) ||
        access("/tmp/profile/.gemini/config/agents/relay.md", R_OK) ||
        access(".agents/agents/relay.md", F_OK) == 0) return 2;
    for (int i = 1; i < argc; ++i)
        if (args[i-1] && strcmp(args[i-1], argv[i])) return 3;
    struct pollfd input = {STDIN_FILENO, POLLIN, 0};
    if (poll(&input, 1, 100) != 0) return 5;
#ifdef STRICT_CHAT
    printf("{\"event\":\"init\",\"init\":{\"tools\":[\"run_command\"],\"model\":\"%s\",\"agent\":\"relay\",\"permission_mode\":\"strict\"}}\n", argv[7]);
#else
    printf("{\"event\":\"init\",\"init\":{\"tools\":[],\"model\":\"%s\",\"agent\":\"relay\",\"permission_mode\":\"request-review\"}}\n", argv[7]);
#endif
    fflush(stdout);
    char line[8192];
    if (!fgets(line, sizeof line, stdin)) return 4;
#ifdef TEAM_PLAN
    if (strcmp(line, EXPECTED_PLAN) || getchar()!=EOF) return 8;
    FILE *once = fopen("/tmp/profile/plan-received", "wx");
    if (!once) return 9;
    fclose(once);
    puts("{\"event\":\"result\",\"result\":{\"status\":\"SUCCESS\",\"response\":\"{\\\"tasks\\\":[{\\\"id\\\":\\\"Implementation\\\",\\\"text\\\":\\\"Correct the implementation\\\",\\\"needs\\\":[],\\\"role\\\":\\\"reasoning\\\"},{\\\"id\\\":\\\"Audit\\\",\\\"text\\\":\\\"Check the arithmetic in the proposed implementation\\\",\\\"needs\\\":[\\\"Implementation\\\"],\\\"role\\\":\\\"light\\\"}]}\"}}");
    return 0;
#endif
    FILE *marker = fopen("/tmp/profile/received", "w");
    if (!marker) return 6;
    fclose(marker);
    if (!strstr(line, "\"event\":\"user\"") ||
        !strstr(line, "fixture request") || getchar() != EOF) return 4;
    puts("{\"event\":\"step_update\",\"step_update\":{\"step_type\":\"agent_response\",\"text_delta\":\"Fixture streaming\"}}");
    fflush(stdout);
    if (strstr(line, "wait")) sleep(30);
    puts("{\"event\":\"result\",\"result\":{\"status\":\"SUCCESS\",\"response\":\"Fixture complete\",\"usage\":{\"total_tokens\":23}}}");
    return 0;
}
