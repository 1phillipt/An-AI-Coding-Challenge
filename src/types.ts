// ========================================
// Type Definitions
// ========================================

export interface Card {
    id: string;
    front: string;
    back: string;
    createdAt: number;
    updatedAt: number;
}

export interface Deck {
    id: string;
    name: string;
    createdAt: number;
}

export interface AppState {
    decks: Deck[];
    cardsByDeckId: Record<string, Card[]>;
    activeDeckId: string | null;
    ui: {
        isModalOpen: boolean;
        activeCardIndex: number;
        isCardFlipped: boolean;
        searchQuery: string;
        isShuffled: boolean;
    };
}

export interface ModalConfig {
    title: string;
    body: string;
    onSubmit?: (data: FormData) => void;
}

export type ModalType = 'new-deck' | 'edit-deck' | 'new-card' | 'edit-card';

export interface StorageData {
    version: number;
    decks: Deck[];
    cardsByDeckId: Record<string, Card[]>;
    activeDeckId: string | null;
}
