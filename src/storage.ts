// ========================================
// LocalStorage Management
// ========================================

import { StorageData, Deck, Card } from './types.js';

const STORAGE_KEY = 'flashcards-app-data';
const STORAGE_VERSION = 1;

/**
 * Load application state from LocalStorage
 */
export function loadState(): StorageData | null {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (!stored) return null;

        const parsed = JSON.parse(stored) as StorageData;
        
        // Version check
        if (parsed.version !== STORAGE_VERSION) {
            console.warn('Storage version mismatch, clearing data');
            return null;
        }

        return parsed;
    } catch (error) {
        console.error('Error loading state from localStorage:', error);
        return null;
    }
}

/**
 * Save application state to LocalStorage
 */
export function saveState(
    decks: Deck[],
    cardsByDeckId: Record<string, Card[]>,
    activeDeckId: string | null
): void {
    try {
        const data: StorageData = {
            version: STORAGE_VERSION,
            decks,
            cardsByDeckId,
            activeDeckId
        };
        
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
        console.error('Error saving state to localStorage:', error);
        // Handle QuotaExceededError
        if (error instanceof DOMException && error.name === 'QuotaExceededError') {
            alert('Storage limit reached. Please delete some decks or cards.');
        }
    }
}

/**
 * Clear all data from LocalStorage
 */
export function clearStorage(): void {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
        console.error('Error clearing localStorage:', error);
    }
}

/**
 * Generate a unique ID
 */
export function generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}
