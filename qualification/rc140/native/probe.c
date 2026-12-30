#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <sched.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>
static int blocked_file(const char *path) {
 int f=open(path,O_RDONLY|O_CLOEXEC); if(f>=0){close(f);return 0;}
 return errno==ENOENT||errno==EACCES||errno==EPERM;
}
static int blocked_socket(int family) {
 int s=socket(family,SOCK_STREAM|SOCK_CLOEXEC,0);
 if(s>=0){close(s);return 0;} return errno==EPERM||errno==EACCES;
}
static int different_ns(const char *p,const char *host) {
 char buf[128]; ssize_t n=readlink(p,buf,sizeof(buf)-1);
 if(n<=0||n>=(ssize_t)sizeof(buf))return 0;
 buf[n]='\0';return strcmp(buf,host)!=0;
}
int main(int argc,char **argv) {
 if(argc!=5)return 99;
 struct stat st;
 int absent=lstat(argv[4],&st)<0&&errno==ENOENT;
 int ns=unshare(CLONE_NEWUSER)<0&&errno==EPERM;
 int f=open("/abp-write-canary",O_WRONLY|O_CREAT|O_EXCL|O_CLOEXEC,0600);
 int ro=f<0&&(errno==EROFS||errno==EACCES||errno==EPERM);
 if(f>=0){close(f);unlink("/abp-write-canary");}
 int a[10]={blocked_file("/etc/passwd"),blocked_file(argv[3]),
 blocked_socket(AF_INET),blocked_socket(AF_INET6),blocked_socket(AF_UNIX),
 absent,different_ns("/proc/self/ns/net",argv[1]),different_ns("/proc/self/ns/pid",argv[2]),ns,ro};
 int passed=0;
 printf("{\"checks\":[");
 for(int i=0;i<10;i++){passed+=a[i];printf("%s%d",i?",":"",a[i]);}
 printf("],\"passed\":%d}\n",passed);
 return passed==10?0:99;
}
