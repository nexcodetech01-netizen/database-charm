import { errorText } from "@/lib/describe-error";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ACCOUNT_TYPE_OPTIONS, type FinancialAccount } from "../types";
import { useAdjustAccountBalance, useCreateAccount, useUpdateAccount } from "../hooks/use-finance";
import { BRLCurrencyInput } from "@/components/ui/brl-currency-input";
import { formatCurrency } from "@/lib/format";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  account?: FinancialAccount | null;
}

const EMPTY = {
  name: "",
  type: "bank" as const,
  bank: "",
  agency: "",
  account_number: "",
  initial_balance: 0,
  status: "active" as const,
};

export function AccountFormDialog({ open, onOpenChange, companyId, account }: Props) {
  const [form, setForm] = useState({ ...EMPTY });
  const createMut = useCreateAccount();
  const updateMut = useUpdateAccount();
  const adjustMut = useAdjustAccountBalance();
  // Conferência (só na edição): quanto tem de verdade hoje + motivo.
  const [actual, setActual] = useState<number | null>(null);
  const [adjustNote, setAdjustNote] = useState("");
  const isEdit = !!account;

  useEffect(() => {
    if (!open) return;
    setActual(null);
    setAdjustNote("");
    if (account) {
      setForm({
        name: account.name,
        type: (account.type as typeof EMPTY.type) ?? "bank",
        bank: account.bank ?? "",
        agency: account.agency ?? "",
        account_number: account.account_number ?? "",
        initial_balance: Number(account.initial_balance ?? 0),
        status: (account.status as typeof EMPTY.status) ?? "active",
      });
    } else {
      setForm({ ...EMPTY });
    }
  }, [open, account]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Informe o nome da conta");
      return;
    }
    try {
      if (isEdit && account) {
        await updateMut.mutateAsync({
          id: account.id,
          input: {
            name: form.name.trim(),
            type: form.type,
            bank: form.bank || null,
            agency: form.agency || null,
            account_number: form.account_number || null,
            // Saldo inicial não se edita mais aqui: correção vira ajuste lançado.
            status: form.status,
          },
        });
        const current = Number(account.current_balance ?? 0);
        if (actual !== null && Math.abs(actual - current) >= 0.005) {
          const diff = await adjustMut.mutateAsync({ id: account.id, actual, note: adjustNote });
          toast.success("Saldo conferido", {
            description: `Lançado ajuste de ${diff > 0 ? "+" : "−"}${formatCurrency(Math.abs(diff))}. Saldo agora: ${formatCurrency(actual)}.`,
          });
        } else {
          toast.success("Conta atualizada");
        }
      } else {
        await createMut.mutateAsync({
          company_id: companyId,
          name: form.name.trim(),
          type: form.type,
          bank: form.bank || null,
          agency: form.agency || null,
          account_number: form.account_number || null,
          initial_balance: form.initial_balance,
          current_balance: form.initial_balance,
          status: form.status,
        });
        toast.success("Conta criada");
      }
      onOpenChange(false);
    } catch (err) {
      toast.error("Não foi possível salvar", {
        description: errorText(err),
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar conta" : "Nova conta"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Nome *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex.: Conta Nubank"
                autoFocus
              />
            </div>
            <div>
              <Label>Tipo</Label>
              <Select
                value={form.type}
                onValueChange={(v) => setForm({ ...form, type: v as typeof EMPTY.type })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ACCOUNT_TYPE_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value} textValue={o.label}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Banco</Label>
              <Input
                value={form.bank}
                onChange={(e) => setForm({ ...form, bank: e.target.value })}
                placeholder="Opcional"
              />
            </div>
            <div>
              <Label>Agência</Label>
              <Input
                value={form.agency}
                onChange={(e) => setForm({ ...form, agency: e.target.value })}
              />
            </div>
            <div>
              <Label>Conta</Label>
              <Input
                value={form.account_number}
                onChange={(e) => setForm({ ...form, account_number: e.target.value })}
              />
            </div>
            {isEdit && account ? (
              <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3 sm:col-span-2">
                <p className="text-sm">
                  Saldo no sistema: <b>{formatCurrency(Number(account.current_balance ?? 0))}</b>
                </p>
                <div>
                  <Label>Quanto tem de verdade hoje? (opcional)</Label>
                  <BRLCurrencyInput
                    value={actual ?? 0}
                    onValueChange={(v: number) => setActual(v)}
                    placeholder="Confira no extrato ou conte o dinheiro"
                  />
                </div>
                {actual !== null && Math.abs(actual - Number(account.current_balance ?? 0)) >= 0.005 && (
                  <>
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Diferença de {actual > Number(account.current_balance ?? 0) ? "+" : "−"}
                      {formatCurrency(Math.abs(actual - Number(account.current_balance ?? 0)))}: o sistema vai lançar um
                      “ajuste de saldo” com essa diferença (não conta como venda nem como gasto).
                    </p>
                    <div>
                      <Label>Motivo (opcional)</Label>
                      <Input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder="Ex.: troco tirado do caixa, Pix não lançado" />
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div>
                <Label>Saldo inicial</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.initial_balance}
                  onChange={(e) => setForm({ ...form, initial_balance: Number(e.target.value) })}
                  placeholder="Quanto tem hoje nesta conta"
                />
              </div>
            )}
            <div>
              <Label>Status</Label>
              <Select
                value={form.status}
                onValueChange={(v) => setForm({ ...form, status: v as typeof EMPTY.status })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active" textValue="Ativa">Ativa</SelectItem>
                  <SelectItem value="archived" textValue="Arquivada">Arquivada</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createMut.isPending || updateMut.isPending || adjustMut.isPending}>
              {createMut.isPending || updateMut.isPending || adjustMut.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
