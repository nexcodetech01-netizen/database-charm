import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Bug real (09/12/2026, Android): ao abrir o pagamento PIX, o QR Code é
 * baixado sob demanda. Uma falha nesse download (versão antiga aberta ou
 * internet instável) recarregava a página INTEIRA, apagando a venda em
 * andamento. A pessoa refazia a venda e o sistema criava outra igual.
 *
 * Regra: só recarrega sozinho quando a pessoa está trocando de tela.
 */
function preloadErrorEvent() {
  const e = new Event("vite:preloadError", { cancelable: true });
  (e as Event & { payload?: unknown }).payload = new Error(
    "Failed to fetch dynamically imported module: /assets/browser-abc.js",
  );
  return e;
}

describe("chunk-recovery", () => {
  let reload: ReturnType<typeof vi.fn>;
  let assign: ReturnType<typeof vi.fn>;
  let pendingHref: string | undefined;

  beforeEach(async () => {
    vi.resetModules();
    sessionStorage.clear();
    reload = vi.fn();
    assign = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...window.location, href: "http://localhost/vendas/novo", reload, assign },
    });
    pendingHref = undefined;
    const mod = await import("../chunk-recovery");
    mod.installChunkRecovery(() => pendingHref);
  });

  it("não recarrega a página se uma parte opcional falhar no meio de uma venda", () => {
    const e = preloadErrorEvent();
    window.dispatchEvent(e);
    expect(reload).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
    // O erro segue para quem chamou (o QR Code trata e mostra o copia-e-cola).
    expect(e.defaultPrevented).toBe(false);
  });

  it("recarrega no destino quando a falha acontece ao trocar de tela", () => {
    pendingHref = "http://localhost/clientes";
    const e = preloadErrorEvent();
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(assign).toHaveBeenCalledWith("http://localhost/clientes");
  });
});
