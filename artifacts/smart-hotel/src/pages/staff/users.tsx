import { useState } from "react";
import { useListHotelUsers, getListHotelUsersQueryKey, useSaveHotelUser, type UserInput } from "@workspace/api-client-react";
import { UserPlus, Pencil, Loader2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, ErrorState, ListSkeleton, Pill, EmptyState } from "@/components/hotel-ui";
import { StaffShell } from "@/components/staff-shell";
import { useHotel, useTitle, errMsg, ROLE, useInvalidateAll } from "@/lib/hotel";
import { cn } from "@/lib/utils";

function Body() {
  const ctx = useHotel();
  const me = ctx.data?.user;
  const users = useListHotelUsers({ query: { enabled: !!me, refetchInterval: 5000, queryKey: getListHotelUsersQueryKey() } });
  const save = useSaveHotelUser();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const [f, setF] = useState<UserInput | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    if (!f) return;
    setErr(null);
    if (!f.id && (!f.password || f.password.length < 8)) { setErr("새 계정은 8자 이상 비밀번호가 필요합니다."); return; }
    if (f.password && f.password.length < 8) { setErr("비밀번호는 8자 이상이어야 합니다."); return; }
    try {
      const r = await save.mutateAsync({ data: { ...f, password: f.password || undefined } });
      toast({ title: "계정 저장 완료", description: r.message }); await invalidate(); setF(null);
    } catch (e) { setErr(errMsg(e)); }
  };

  return (
    <>
      <PageHeader eyebrow="STAFF ACCOUNTS" title="직원 계정 관리" desc="비밀번호는 서버에서 해시로 저장됩니다. 계정은 삭제 대신 비활성화하여 처리 이력을 보존합니다."
        actions={<Button className="h-11" onClick={() => { setErr(null); setF({ username: "", name: "", password: "", role: "FRONT", isActive: true }); }} data-testid="button-add-user"><UserPlus className="mr-1.5 h-4 w-4" />계정 추가</Button>} />
      {users.isLoading && <ListSkeleton />}
      {users.isError && <ErrorState error={users.error} onRetry={() => users.refetch()} />}
      {users.data?.length === 0 && <EmptyState icon={<Users className="h-6 w-6" />} title="직원 계정이 없습니다" />}
      <div className="overflow-hidden rounded-2xl border bg-card">
        {(users.data ?? []).map((u) => (
          <div key={u.id} className={cn("flex flex-wrap items-center gap-4 border-b px-5 py-4 last:border-0", !u.isActive && "opacity-60")} data-testid={`row-user-${u.id}`}>
            <div className="grid h-11 w-11 place-items-center rounded-full bg-[#142B45] font-bold text-[#C9A66B]">{u.name.slice(0, 1)}</div>
            <div className="min-w-[140px] flex-1"><div className="font-semibold">{u.name} {u.id === me?.id && <span className="text-xs text-[#8a6a35]">(나)</span>}</div><div className="font-mono text-xs text-muted-foreground">{u.username}</div></div>
            <Pill tone={u.role === "ADMIN" ? "gold" : "navy"} label={ROLE[u.role]} />
            <Pill tone={u.isActive ? "success" : "neutral"} label={u.isActive ? "활성" : "비활성"} />
            <Button variant="outline" className="h-10" onClick={() => { setErr(null); setF({ id: u.id, username: u.username, name: u.name, role: u.role, isActive: u.isActive, password: "" }); }} data-testid={`button-edit-user-${u.id}`}><Pencil className="mr-1.5 h-4 w-4" />편집</Button>
          </div>
        ))}
      </div>
      <Dialog open={!!f} onOpenChange={(v) => !v && setF(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="font-display text-xl">{f?.id ? "계정 편집" : "계정 추가"}</DialogTitle><DialogDescription>{f?.id ? "비밀번호를 비워두면 기존 비밀번호가 유지됩니다." : "역할에 따라 접근 가능한 메뉴가 달라집니다."}</DialogDescription></DialogHeader>
          {f && (
            <div className="space-y-4">
              <div className="space-y-1.5"><Label>아이디</Label><Input className="h-11" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} data-testid="input-user-username" /></div>
              <div className="space-y-1.5"><Label>이름</Label><Input className="h-11" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="input-user-name" /></div>
              <div className="space-y-1.5"><Label>{f.id ? "새 비밀번호 (선택)" : "비밀번호 (8자 이상)"}</Label><Input type="password" autoComplete="new-password" className="h-11" value={f.password ?? ""} onChange={(e) => setF({ ...f, password: e.target.value })} data-testid="input-user-password" /></div>
              <div className="space-y-1.5"><Label>역할</Label>
                <div className="grid grid-cols-2 gap-1 rounded-lg border p-1">{(["FRONT", "ADMIN"] as const).map((r) => <button key={r} type="button" onClick={() => setF({ ...f, role: r })} className={cn("h-10 rounded-md text-sm font-semibold", f.role === r ? "bg-[#142B45] text-white" : "")} data-testid={`button-role-${r}`}>{ROLE[r]}</button>)}</div>
              </div>
              <label className="flex items-center justify-between rounded-xl border p-3"><span className="text-sm font-medium">계정 활성화</span><Switch checked={f.isActive} onCheckedChange={(v) => setF({ ...f, isActive: v })} data-testid="switch-user-active" /></label>
            </div>
          )}
          {err && <p className="text-sm text-[#b91c1c]" data-testid="text-user-error">{err}</p>}
          <DialogFooter><Button variant="outline" className="h-11" onClick={() => setF(null)}>닫기</Button><Button className="h-11" onClick={submit} disabled={save.isPending} data-testid="button-save-user">{save.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}저장</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function UsersAdmin() {
  useTitle("직원 계정 관리", "직원 계정 생성, 역할, 비밀번호, 비활성화");
  return <StaffShell adminOnly><Body /></StaffShell>;
}
