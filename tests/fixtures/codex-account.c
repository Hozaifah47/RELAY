// Offline App Server double. Only a synthetic scenario name is mounted.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#define THREAD "8b140264-7d81-434b-9549-bbe6ce905839"
#define SCOPE "\"threadId\":\"" THREAD "\",\"turnId\":\"one\""
int main(int argc, char **argv) {
  if (argc < 2 || access("/bin/sh",F_OK)==0 || access("/home/relay/config.toml",F_OK)==0 ||
      access("/home/relay/marker",F_OK)==0 || getenv("OPENAI_API_KEY")) return 1;
  if (!strcmp(argv[argc-1],"--device-auth")) {
    FILE *file=fopen("/home/relay/auth.json","wx");
    if (!file) return 2;
    fputs("ok",file);
    return fclose(file);
  }
#ifdef REFUSE_STATUS
  return 8;
#endif
  FILE *file=fopen("/home/relay/auth.json","r");
  char mode[40], line[65536];
  if (!file || !fgets(mode,sizeof mode,file) || fopen("/home/relay/auth.json","a")) return 3;
  fclose(file);
  if (strcmp(argv[argc-1],"app-server")) return 4;
  setbuf(stdout,NULL);
  while(fgets(line,sizeof line,stdin)){
    const char *key=strstr(line,"\"id\":");
    if(!key) continue;
    int id=atoi(key+5);
    if(strstr(line,"\"initialize\"") && strstr(line,"\"experimentalApi\":true"))
      printf("{\"id\":%d,\"result\":{\"userAgent\":\"relay/%s test\"}}\n",id,
        !strcmp(mode,"legacy") ? "0.179.0" : "0.180.0");
    else if(strstr(line,"account/read"))
      printf("{\"id\":%d,\"result\":{\"account\":{\"type\":\"%s\",\"planType\":\"free\",\"email\":\"ignored@example.invalid\"},\"requiresOpenaiAuth\":true}}\n",id, !strcmp(mode,"key")?"apiKey":"chatgpt");
    else if(strstr(line,"account/rateLimits/read"))
      printf("{\"id\":%d,\"result\":{\"ordinaryUsageAllowed\":%s,\"rateLimits\":{\"primary\":{\"usedPercent\":30},\"secondary\":null,\"spendControlReached\":false,\"rateLimitReachedType\":null}}}\n",id,!strcmp(mode,"quota")?"false":!strcmp(mode,"unknown")?"null":"true");
    else if(strstr(line,"model/list"))
      printf("{\"id\":%d,\"result\":{\"data\":[{\"model\":\"reviewed\",\"displayName\":\"Listed model\",\"isDefault\":true,\"hidden\":false}]}}\n",id);
    else if(strstr(line,"thread/start")){
      if(!strstr(line,"\"isolatedDynamicTools\":true") || !strstr(line,"\"dynamicTools\":[]") ||
        !strstr(line,"\"environments\":[]") || !strstr(line,"\"approvalPolicy\":\"on-request\"") ||
        !strstr(line,"\"ephemeral\":true") || !strstr(line,"\"sandbox\":\"read-only\"")) return 5;
      printf("{\"id\":%d,\"result\":{\"thread\":{\"id\":\"" THREAD "\",\"turns\":[],\"ephemeral\":true,\"cwd\":\"/tmp/work\"},\"isolatedDynamicTools\":%s,\"model\":\"%s\",\"modelProvider\":\"openai\",\"runtimeWorkspaceRoots\":[],\"instructionSources\":[],\"cwd\":\"/tmp/work\",\"approvalPolicy\":\"on-request\",\"approvalsReviewer\":\"user\",\"sandbox\":{\"type\":\"readOnly\",\"networkAccess\":false}}}\n",id,!strcmp(mode,"tools")?"false":"true",!strcmp(mode,"switch")?"other":"reviewed");
    } else if(strstr(line,"turn/start")){
      if(!strstr(line,"approved text")) return 6;
      printf("{\"id\":%d,\"result\":{\"turn\":{\"id\":\"one\"}}}\n",id);
      if(!strcmp(mode,"malformed")) puts("{\"method\":\"item/started\",\"params\":{\"item\":{\"type\":\"commandExecution\"}}}");
      if(!strcmp(mode,"rerouted")) puts("{\"method\":\"model/rerouted\",\"params\":{" SCOPE ",\"fromModel\":\"reviewed\",\"toModel\":\"other\"}}");
      if(!strcmp(mode,"wrong-turn")) puts("{\"method\":\"item/agentMessage/delta\",\"params\":{\"threadId\":\"" THREAD "\",\"turnId\":\"two\",\"itemId\":\"other\",\"delta\":\"Wrong\"}}");
      if(!strcmp(mode,"tool-output")) puts("{\"method\":\"item/commandExecution/outputDelta\",\"params\":{" SCOPE "}}");
      if(!strcmp(mode,"tool-step")) puts("{\"method\":\"item/started\",\"params\":{" SCOPE ",\"item\":{\"type\":\"commandExecution\"}}}");
      if(!strcmp(mode,"approval")) puts("{\"id\":100,\"method\":\"item/fileChange/requestApproval\",\"params\":{" SCOPE "}}");
      puts("{\"method\":\"item/agentMessage/delta\",\"params\":{" SCOPE ",\"itemId\":\"msg\",\"delta\":\"Reviewed reply\"}}");
      if(!strcmp(mode,"hold")) sleep(30);
      if(!strcmp(mode,"mismatch")) puts("{\"method\":\"item/completed\",\"params\":{" SCOPE ",\"item\":{\"id\":\"msg\",\"type\":\"agentMessage\",\"text\":\"Changed\"}}}");
      if(strcmp(mode,"unfinished")){
        const char *extra=!strcmp(mode,"partial")?",\"phase\":\"partial_answer\"":!strcmp(mode,"moderated")?",\"moderation\":{\"moderated\":true}":"";
        for(int i=0;i<(!strcmp(mode,"duplicate")?2:1);i++)
          printf("{\"method\":\"item/completed\",\"params\":{" SCOPE ",\"item\":{\"id\":\"msg\",\"type\":\"agentMessage\",\"text\":\"Reviewed reply\"%s}}}\n",extra);
      }
      puts("{\"method\":\"thread/tokenUsage/updated\",\"params\":{" SCOPE ",\"tokenUsage\":{\"total\":{\"totalTokens\":41}}}}");
      puts("{\"method\":\"turn/completed\",\"params\":{\"threadId\":\"" THREAD "\",\"turn\":{\"id\":\"one\",\"status\":\"completed\"}}}");
    } else return 7;
  }
  return 0;
}
