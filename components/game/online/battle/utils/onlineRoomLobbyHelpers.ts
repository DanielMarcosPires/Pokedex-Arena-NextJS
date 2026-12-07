import type { OnlineRoomRole } from "@/game/online/supabaseRoom";

export function resolveHostStatusText(params: {
    isOwner: boolean;
    ownReady: boolean;
    opponentReady: boolean;
}): string {
    const { isOwner, ownReady, opponentReady } = params;
    if (!isOwner) return "Dono das regras";
    if (ownReady) return "Time confirmado";
    if (opponentReady) return "Adversário pronto — confirme seu time";
    return "Escolhendo o time";
}

export function resolveGuestStatusText(params: {
    isOwner: boolean;
    opponentConnected: boolean;
    ownReady: boolean;
    opponentReady: boolean;
}): string {
    const { isOwner, opponentConnected, ownReady, opponentReady } = params;
    if (!opponentConnected) return "Aguardando conexão";
    const ready = isOwner ? opponentReady : ownReady;
    if (ready) return "Time confirmado";
    return isOwner ? "Escolhendo o time" : "Escolha seu time";
}

export function resolveLobbyHelperText(params: {
    role: OnlineRoomRole | null;
    canStart: boolean;
    ownReady: boolean;
    opponentReady: boolean;
}): string | null {
    const { role, canStart, ownReady, opponentReady } = params;
    if (role === "owner") {
        if (canStart) return null;
        return "Confirme seu time e aguarde o convidado confirmar o dele.";
    }
    if (ownReady && opponentReady) {
        return "Os dois times estão confirmados. O anfitrião iniciará a batalha.";
    }
    return "Confirme seu time no painel abaixo quando estiver pronto.";
}

export async function copyRoomInviteLink(roomCode: string): Promise<string> {
    if (typeof window === "undefined" || !roomCode) {
        return "Não foi possível copiar o link.";
    }
    const inviteUrl = new URL(window.location.href);
    inviteUrl.searchParams.set("room", roomCode);
    try {
        await navigator.clipboard.writeText(inviteUrl.toString());
        return "Link copiado!";
    } catch {
        return "Não foi possível copiar o link.";
    }
}