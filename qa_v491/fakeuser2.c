/* 샌드박스에 /etc/passwd 가 없어 initdb/postgres 가 getpwuid() 로 죽는다.
   테스트용 DB를 띄울 때만 uid 1000 의 가짜 사용자/그룹 정보를 돌려준다.
   (헤더·libc 의존 없이 freestanding 으로 컴파일: zig cc -nostdlib) */

typedef unsigned int gid_t;

struct passwd {
    char *pw_name;
    char *pw_passwd;
    unsigned int pw_uid;
    unsigned int pw_gid;
    char *pw_gecos;
    char *pw_dir;
    char *pw_shell;
};

struct group {
    char *gr_name;
    char *gr_passwd;
    unsigned int gr_gid;
    char **gr_mem;
};

static char s_name[] = "u";
static char s_x[] = "x";
static char s_empty[] = "";
static char s_home[] = "/workspace";
static char s_shell[] = "/bin/sh";
static char *s_mem[] = { 0 };

static struct passwd g_pw = {
    s_name, s_x, 1000, 1000, s_empty, s_home, s_shell
};

static struct group g_gr = { s_name, s_x, 1000, s_mem };

struct passwd *getpwuid(unsigned int uid) { (void)uid; return &g_pw; }

int getpwuid_r(unsigned int uid, struct passwd *pwd, char *buf, unsigned long buflen, struct passwd **result) {
    (void)uid; (void)buf; (void)buflen;
    if (result) *result = pwd;
    if (!pwd) return 0;
    *pwd = g_pw;
    return 0;
}

struct passwd *getpwnam(const char *name) { (void)name; return &g_pw; }

int getpwnam_r(const char *name, struct passwd *pwd, char *buf, unsigned long buflen, struct passwd **result) {
    (void)name; (void)buf; (void)buflen;
    if (result) *result = pwd;
    if (!pwd) return 0;
    *pwd = g_pw;
    return 0;
}

struct group *getgrgid(unsigned int gid) { (void)gid; return &g_gr; }

int getgrgid_r(unsigned int gid, struct group *grp, char *buf, unsigned long buflen, struct group **result) {
    (void)gid; (void)buf; (void)buflen;
    if (result) *result = grp;
    if (!grp) return 0;
    *grp = g_gr;
    return 0;
}

char *getlogin(void) { return s_name; }

int getlogin_r(char *buf, unsigned long len) {
    if (buf && len) {
        unsigned long i = 0;
        if (len > 2) { buf[0] = 'u'; i = 1; }
        buf[i] = '\0';
    }
    return 0;
}
