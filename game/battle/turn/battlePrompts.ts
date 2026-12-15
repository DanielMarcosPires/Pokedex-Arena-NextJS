export const battlePrompts = {
    move: (name: string) => `O que ${name} vai fazer?`,
    target: (name: string) => `Escolha o alvo para ${name || "o golpe"}.`,
    switch: (name: string) => `Escolha quem entra no lugar de ${name}.`,
    waiting: "Aguardando a escolha do adversário...",
    executing: "A batalha está em andamento...",
};
