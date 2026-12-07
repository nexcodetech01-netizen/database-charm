import { errorText } from "@/lib/describe-error";
import { Checkbox } from "@/components/ui/checkbox";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Package, ShoppingBag, Power, PowerOff, Tag, Play, Pause, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  DataTableActions,
  EnterpriseDataTable,
  type DataTableColumn,
} from "@/components/design";
import { formatCurrency, formatNumber } from "@/lib/format";
import { ProductStatusBadge } from "./product-status-badge";
import { ProductThumb } from "./product-thumb";
import { MercadoLivreBadge } from "./mercadolivre-badge";
import { PublishToMercadoLivreDialog } from "./publish-to-ml-dialog";
import { useEnabledModules } from "@/features/modules/use-enabled-modules";
import { useSignedImageUrls, useDeactivateProduct, useUpdateProduct } from "../hooks/use-products";
import type { Product } from "../types";
import { LabelPrintDialog } from "@/features/printing";
import { updateMercadoLivreItem, syncProductToMercadoLivre } from "@/lib/mercadolivre-sync.functions";
import { useCardPriceConfig } from "@/features/payment-methods/hooks/use-card-price-config";
import { calcPrecoCartao } from "@/lib/pricing/card-price";
import { loadErrorText } from "@/components/layout/table-error-row";
import { describeVariant } from "../lib/product-identity";

type Row = Product & {
  category?: { id: string; name: string } | null;
  supplier?: { id: string; name: string } | null;
};

interface Props {
  companyId?: string;
  rows: Row[];
  isLoading: boolean;
  /** Falha ao carregar: mostra erro em vez de lista vazia. */
  isError?: boolean;
  onRetry?: () => void;
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  /** Caixinhas para selecionar produtos (ex.: imprimir etiquetas). */
  selection?: {
    isSelected: (id: string) => boolean;
    toggle: (rows: Row[], checked: boolean) => void;
  };
}

export function ProductTable({ companyId, rows, isLoading, isError, onRetry, total, page, pageSize, onPageChange, selection }: Props) {
  // Mercado Livre desligado em Configurações › Módulos: some o botão de anunciar.
  const showMl = useEnabledModules().isEnabled("mercadolivre");
  const [publishTarget, setPublishTarget] = useState<Product | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Product | null>(null);
  const [labelTarget, setLabelTarget] = useState<Product | null>(null);
  const deactivate = useDeactivateProduct();
  const updateProduct = useUpdateProduct();
  const updateMlItem = useServerFn(updateMercadoLivreItem);
  const syncMlItem = useServerFn(syncProductToMercadoLivre);
  const [isUpdatingMl, setIsUpdatingMl] = useState<string | null>(null);
  const cardConfigQ = useCardPriceConfig(companyId);

  const handleUpdateMlStatus = async (productId: string, status: "active" | "paused") => {
    setIsUpdatingMl(productId);
    try {
      await updateMlItem({ data: { productId, status } });
      toast.success(status === "active" ? "Anúncio reativado" : "Anúncio pausado");
    } catch (err) {
      toast.error(errorText(err, "Falha ao atualizar anúncio"));
    } finally {
      setIsUpdatingMl(null);
    }
  };

  const handleSyncMlPrice = async (productId: string) => {
    setIsUpdatingMl(productId);
    try {
      await syncMlItem({ data: { productId } });
      toast.success("Preço e estoque sincronizados com o ML");
    } catch (err) {
      toast.error(errorText(err, "Falha ao sincronizar"));
    } finally {
      setIsUpdatingMl(null);
    }
  };

  // Agrega paths do dataset atual em UMA única assinatura em lote (evita N queries).
  const coverPaths = useMemo(
    () =>
      Array.from(
        new Set(
          rows
            .map((r) => (r as Row & { cover_image_path?: string | null }).cover_image_path)
            .filter((p): p is string => !!p),
        ),
      ),
    [rows],
  );
  // 300px é suficiente para a miniatura da tabela (renderizada a 40px @3x).
  const { data: signed = [] } = useSignedImageUrls(coverPaths, 300);
  const urlByPath = useMemo(
    () => new Map(signed.map((s) => [s.path, s.signedUrl] as const)),
    [signed],
  );

  const allOnPage = rows.length > 0 && !!selection && rows.every((r) => selection.isSelected(r.id));
  const someOnPage = !!selection && rows.some((r) => selection.isSelected(r.id));

  const columns: DataTableColumn<Row>[] = useMemo(
    () => [
      ...(selection
        ? [
            {
              id: "select",
              width: "w-[40px]",
              header: (
                <Checkbox
                  aria-label="Selecionar todos da página"
                  checked={allOnPage ? true : someOnPage ? "indeterminate" : false}
                  onCheckedChange={(v) => selection.toggle(rows, !!v)}
                />
              ),
              cell: (p: Row) => (
                <div onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    aria-label={`Selecionar ${p.name}`}
                    checked={selection.isSelected(p.id)}
                    onCheckedChange={(v) => selection.toggle([p], !!v)}
                  />
                </div>
              ),
            } satisfies DataTableColumn<Row>,
          ]
        : []),
      {
        id: "photo",
        header: "Foto",
        width: "w-[64px]",
        cell: (p) => {
          const path =
            (p as Row & { cover_image_path?: string | null }).cover_image_path ?? null;
          return (
            <ProductThumb
              signedUrl={path ? urlByPath.get(path) ?? null : null}
              alt={p.name}
              size="sm"
            />
          );
        },
      },
      {
        id: "name",
        header: "Produto",
        cell: (p) => (
          <>
            <div className="flex items-center gap-2">
              <Link
                to="/produtos/$productId"
                params={{ productId: p.id }}
                className="font-medium hover:text-primary"
              >
                {p.name}
              </Link>
              <MercadoLivreBadge
                mlItemId={(p as Product & { ml_item_id?: string | null }).ml_item_id ?? null}
                permalink={
                  (p as Product & { ml_permalink?: string | null }).ml_permalink ?? null
                }
                compact
              />
            </div>
            {(() => {
              // Marca + variação (modelo · cor · tamanho) para diferenciar
              // produtos de mesmo nome.
              const sub = [p.brand, describeVariant(p as never)]
                .filter((v) => v && String(v).trim())
                .join(" · ");
              return sub ? <p className="text-xs text-muted-foreground">{sub}</p> : null;
            })()}
          </>
        ),
      },
      {
        id: "sku",
        header: "SKU",
        className: "font-mono text-xs",
        cell: (p) => p.sku ?? "—",
      },
      {
        id: "category",
        header: "Categoria",
        className: "text-sm",
        hideBelow: "md",
        cell: (p) => p.category?.name ?? "—",
      },
      {
        id: "supplier",
        header: "Fornecedor",
        className: "text-sm",
        hideBelow: "lg",
        cell: (p) => p.supplier?.name ?? "—",
      },
      {
        id: "price",
        header: "Preços",
        align: "right",
        className: "tabular-nums",
        cell: (p) => (
          <div className="flex flex-col items-end">
            <span>{formatCurrency(Number(p.price))} à vista</span>
            {cardConfigQ.data?.active ? (
              <span className="text-xs text-muted-foreground">
                {formatCurrency(calcPrecoCartao(Number(p.price), cardConfigQ.data))} no cartão
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: "stock",
        header: "Estoque",
        align: "right",
        className: "tabular-nums",
        cell: (p) => {
          const isKit = (p as any).product_type === "kit";
          const stock = Number(p.stock);
          const minStock = Number(p.min_stock);


          return (
            <div className="flex flex-col items-end">
              <span
                className={cn(
                  "tabular-nums",
                  stock <= minStock && !isKit ? "font-medium text-warning" : undefined
                )}
                title={isKit ? "Estoque calculado (Mínimo dos componentes)" : undefined}
              >
                {formatNumber(stock)} {p.unit}
              </span>
              {isKit && (
                <span className="text-[9px] uppercase tracking-tighter text-blue-500 font-bold bg-blue-50 dark:bg-blue-900/20 px-1 rounded-sm">
                  Kit / Virtual
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        cell: (p) => <ProductStatusBadge status={p.status} />,
      },
    ],
    [urlByPath, cardConfigQ.data, selection, rows, allOnPage, someOnPage],
  );

  return (
    <EnterpriseDataTable<Row>
      rows={rows}
      columns={columns}
      getRowId={(p) => p.id}
      isLoading={isLoading}
      error={isError ? loadErrorText("os produtos") : undefined}
      onRetry={onRetry}
      empty={{
        icon: Package,
        title: "Nenhum produto encontrado",
        description: "Ajuste os filtros ou cadastre um novo produto.",
      }}
      pagination={{ page, pageSize, total, onPageChange }}
      rowActions={(p) => {
        const mlItemId = (p as Product & { ml_item_id?: string | null }).ml_item_id ?? null;
        return (
          <>
            {showMl && (
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  setPublishTarget(p as Product);
                }}
                title={mlItemId ? "Reanunciar no Mercado Livre" : "Anunciar no Mercado Livre"}
              >
                <ShoppingBag className="mr-1.5 h-4 w-4" />
                {mlItemId ? "Reanunciar" : "Anunciar no ML"}
              </Button>
            )}
            <DataTableActions>
              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault();
                  setLabelTarget(p as Product);
                }}
              >
                <Tag className="mr-2 h-4 w-4" />
                Imprimir etiqueta
              </DropdownMenuItem>

              {showMl && mlItemId && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={!!isUpdatingMl}
                    onSelect={(e) => {
                      e.preventDefault();
                      handleUpdateMlStatus(p.id, "active");
                    }}
                  >
                    <Play className="mr-2 h-4 w-4" />
                    Reativar no ML
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!!isUpdatingMl}
                    onSelect={(e) => {
                      e.preventDefault();
                      handleUpdateMlStatus(p.id, "paused");
                    }}
                  >
                    <Pause className="mr-2 h-4 w-4" />
                    Pausar no ML
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!!isUpdatingMl}
                    onSelect={(e) => {
                      e.preventDefault();
                      handleSyncMlPrice(p.id);
                    }}
                  >
                    <RefreshCw className={`mr-2 h-4 w-4 ${isUpdatingMl === p.id ? "animate-spin" : ""}`} />
                    Sincronizar Preço/Estoque
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}

              {p.status === "active" ? (
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setDeactivateTarget(p as Product);
                  }}
                  className="text-destructive focus:text-destructive"
                >
                  <PowerOff className="mr-2 h-4 w-4" />
                  Inativar produto
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  disabled={updateProduct.isPending}
                  onSelect={async (e) => {
                    e.preventDefault();
                    try {
                      await updateProduct.mutateAsync({ id: p.id, input: { status: "active" } });
                      toast.success("Produto ativado");
                    } catch (err) {
                      toast.error(errorText(err, "Falha ao ativar produto"));
                    }
                  }}
                >
                  <Power className="mr-2 h-4 w-4" />
                  Ativar produto
                </DropdownMenuItem>
              )}
            </DataTableActions>
          </>
        );
      }}
    >
      {labelTarget ? (
        <LabelPrintDialog
          open={!!labelTarget}
          onOpenChange={(open) => {
            if (!open) setLabelTarget(null);
          }}
          companyId={labelTarget.company_id}
          item={{
            name: labelTarget.name,
            sku: labelTarget.sku,
            barcode: labelTarget.barcode,
            price: Number(labelTarget.price),
            // Estampa e cor numa linha; o tamanho vai em destaque.
            variant:
              describeVariant({
                model: (labelTarget as { model?: string | null }).model,
                color: (labelTarget as { color?: string | null }).color,
              }) || null,
            size: (labelTarget as { size?: string | null }).size ?? null,
          }}
        />
      ) : null}

      {publishTarget ? (
        <PublishToMercadoLivreDialog
          product={publishTarget}
          open={!!publishTarget}
          onOpenChange={(open) => {
            if (!open) setPublishTarget(null);
          }}
        />
      ) : null}

      <AlertDialog
        open={!!deactivateTarget}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Inativar produto?</AlertDialogTitle>
            <AlertDialogDescription>
              {deactivateTarget?.name
                ? `"${deactivateTarget.name}" deixará de aparecer nos seletores de venda e compra. `
                : ""}
              O histórico, SKU, imagens e movimentações de estoque serão preservados. Você poderá reativá-lo depois editando o produto.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deactivate.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deactivate.isPending}
              onClick={async (e) => {
                e.preventDefault();
                if (!deactivateTarget) return;
                try {
                  await deactivate.mutateAsync(deactivateTarget.id);
                  toast.success("Produto inativado");
                  setDeactivateTarget(null);
                } catch (err) {
                  toast.error(
                    errorText(err, "Falha ao inativar produto"),
                  );
                }
              }}
            >
              {deactivate.isPending ? "Inativando..." : "Inativar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </EnterpriseDataTable>
  );
}
