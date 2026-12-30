#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <linux/audit.h>
#include <linux/capability.h>
#include <linux/filter.h>
#include <linux/seccomp.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/socket.h>
#include <sys/syscall.h>
#include <unistd.h>
#include <openssl/sha.h>
#define REJECT(n) BPF_JUMP(BPF_JMP|BPF_JEQ|BPF_K,n,0,1), BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_ERRNO|EPERM)
static int secure(void){
 struct __user_cap_header_struct h={_LINUX_CAPABILITY_VERSION_3,0};
 struct __user_cap_data_struct d[2]={{0}};
 if(prctl(PR_SET_NO_NEW_PRIVS,1,0,0,0)||syscall(SYS_capset,&h,d))return -1;
 struct sock_filter f[]={
 BPF_STMT(BPF_LD|BPF_W|BPF_ABS,offsetof(struct seccomp_data,arch)),
 BPF_JUMP(BPF_JMP|BPF_JEQ|BPF_K,AUDIT_ARCH_X86_64,1,0),
 BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_KILL_PROCESS),
 BPF_STMT(BPF_LD|BPF_W|BPF_ABS,offsetof(struct seccomp_data,nr)),
 BPF_JUMP(BPF_JMP|BPF_JGE|BPF_K,0x40000000,0,1),BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_KILL_PROCESS),
 REJECT(SYS_socket),REJECT(SYS_socketpair),REJECT(SYS_connect),REJECT(SYS_execve),REJECT(SYS_execveat),REJECT(SYS_clone),REJECT(SYS_clone3),REJECT(SYS_fork),REJECT(SYS_vfork),REJECT(SYS_mount),REJECT(SYS_unshare),REJECT(SYS_setns),REJECT(SYS_ptrace),REJECT(SYS_bpf),REJECT(SYS_io_uring_setup),
 BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_ALLOW)};
 struct sock_fprog p={sizeof(f)/sizeof(f[0]),f};
 return prctl(PR_SET_SECCOMP,SECCOMP_MODE_FILTER,&p);
}
int main(int argc,char**argv){
 if(secure())return 98;
 if(argc!=2)return 97;
 if(!strcmp(argv[1],"canary")){
 int f=open("/etc/passwd",O_RDONLY);if(f>=0){close(f);return 99;}
 int fs=errno==ENOENT||errno==EACCES||errno==EPERM;
 int s=socket(AF_INET,SOCK_STREAM,0);if(s>=0){close(s);return 99;}int net=errno==EPERM;
 s=socket(AF_UNIX,SOCK_STREAM,0);if(s>=0){close(s);return 99;}int unixs=errno==EPERM;
 if(!fs||!net||!unixs)return 98;
 puts("{\"filesystemBlocked\":true,\"inetSocketBlocked\":true,\"unixSocketBlocked\":true}");return 0;
 }
 if(strcmp(argv[1],"hash"))return 97;
 unsigned char buf[4097],hash[32];size_t n=fread(buf,1,sizeof(buf),stdin);
 if(ferror(stdin)||n>4096)return 97;
 SHA256(buf,n,hash);for(int i=0;i<32;i++)printf("%02x",hash[i]);puts("");return 0;
}
