"use client";

import { createContext, useContext, type ReactNode } from "react";

export type BattlePerspectiveRole = "owner" | "guest";

export interface BattlefieldContextValue {
    perspective: BattlePerspectiveRole;
    isSwitching?: boolean;
}

const BattlefieldContext = createContext<BattlefieldContextValue>({
    perspective: "owner",
    isSwitching: false,
});

export function BattlefieldProvider({
    perspective,
    isSwitching = false,
    children,
}: BattlefieldContextValue & { children: ReactNode }) {
    return (
        <BattlefieldContext.Provider value={{ perspective, isSwitching }}>
            {children}
        </BattlefieldContext.Provider>
    );
}

export function useBattlefield(): BattlefieldContextValue {
    return useContext(BattlefieldContext);
}