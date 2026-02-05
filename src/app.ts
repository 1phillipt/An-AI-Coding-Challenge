

import { AppState, Card, Deck, ModalType } from './types.js';
import { loadState, saveState, generateId } from './storage.js';


const state: AppState = {
    decks: [],
    cardsByDeckId: {},
    activeDeckId: null,
    ui: {
        isModalOpen: false,
        activeCardIndex: 0,
        isCardFlipped: false,
        searchQuery: '',
        isShuffled: false
    }
};


let shuffledIndices: number[] = [];


function init(): void {
    // Load saved state
    const savedState = loadState();
    if (savedState) {
        state.decks = savedState.decks;
        state.cardsByDeckId = savedState.cardsByDeckId;
        state.activeDeckId = savedState.activeDeckId;
    }

    // Setup event listeners (using event delegation)
    setupEventListeners();

    // Initial render
    render();

    console.log('Flashcards app initialized');
}


function setupEventListeners(): void {
    // Header actions
    document.getElementById('new-deck-btn')?.addEventListener('click', () => openNewDeckModal());

    // Deck actions
    document.getElementById('edit-deck-btn')?.addEventListener('click', () => openEditDeckModal());
    document.getElementById('delete-deck-btn')?.addEventListener('click', () => handleDeleteDeck());

    // Card actions
    document.getElementById('new-card-btn')?.addEventListener('click', () => openNewCardModal());
    document.getElementById('shuffle-btn')?.addEventListener('click', () => handleShuffle());

    // Study controls
    document.getElementById('flip-btn')?.addEventListener('click', () => handleFlipCard());
    document.getElementById('prev-btn')?.addEventListener('click', () => handlePrevCard());
    document.getElementById('next-btn')?.addEventListener('click', () => handleNextCard());

    // Search with debounce
    let searchTimeout: number;
    document.getElementById('search-input')?.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = window.setTimeout(() => {
            state.ui.searchQuery = (e.target as HTMLInputElement).value;
            renderCardArea();
        }, 300);
    });

    // Modal close
    document.getElementById('modal-close-btn')?.addEventListener('click', () => closeModal());
    document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) {
            closeModal();
        }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', handleKeyboardShortcuts);

    // Deck list delegation (for dynamically rendered decks)
    document.getElementById('decks-list')?.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        const deckItem = target.closest('.deck-item');
        if (deckItem) {
            const deckId = deckItem.getAttribute('data-deck-id');
            if (deckId) {
                setActiveDeck(deckId);
            }
        }
    });
}

// ========================================
// Keyboard Shortcuts
// ========================================
function handleKeyboardShortcuts(e: KeyboardEvent): void {
    // Don't handle shortcuts when modal is open or typing in input
    if (state.ui.isModalOpen || (e.target as HTMLElement).tagName === 'INPUT' || 
        (e.target as HTMLElement).tagName === 'TEXTAREA') {
        // ESC to close modal
        if (e.key === 'Escape' && state.ui.isModalOpen) {
            closeModal();
        }
        return;
    }

    const cards = getFilteredCards();
    if (!cards || cards.length === 0) return;

    switch (e.key) {
        case ' ':
        case 'Spacebar':
            e.preventDefault();
            handleFlipCard();
            break;
        case 'ArrowLeft':
            e.preventDefault();
            handlePrevCard();
            break;
        case 'ArrowRight':
            e.preventDefault();
            handleNextCard();
            break;
    }
}

// ========================================
// Deck Operations
// ========================================
function createDeck(name: string): void {
    const deck: Deck = {
        id: generateId(),
        name: name.trim(),
        createdAt: Date.now()
    };

    state.decks.push(deck);
    state.cardsByDeckId[deck.id] = [];
    state.activeDeckId = deck.id;

    persistState();
    render();
}

function updateDeck(deckId: string, name: string): void {
    const deck = state.decks.find(d => d.id === deckId);
    if (deck) {
        deck.name = name.trim();
        persistState();
        render();
    }
}

function deleteDeck(deckId: string): void {
    const deckIndex = state.decks.findIndex(d => d.id === deckId);
    if (deckIndex === -1) return;

    const deckName = state.decks[deckIndex].name;
    if (!confirm(`Delete deck "${deckName}" and all its cards?`)) {
        return;
    }

    state.decks.splice(deckIndex, 1);
    delete state.cardsByDeckId[deckId];

    if (state.activeDeckId === deckId) {
        state.activeDeckId = state.decks.length > 0 ? state.decks[0].id : null;
    }

    persistState();
    render();
}

function setActiveDeck(deckId: string): void {
    state.activeDeckId = deckId;
    state.ui.activeCardIndex = 0;
    state.ui.isCardFlipped = false;
    state.ui.searchQuery = '';
    state.ui.isShuffled = false;
    shuffledIndices = [];

    // Clear search input
    const searchInput = document.getElementById('search-input') as HTMLInputElement;
    if (searchInput) searchInput.value = '';

    persistState();
    render();
}

// ========================================
// Card Operations
// ========================================
function createCard(front: string, back: string): void {
    if (!state.activeDeckId) return;

    const card: Card = {
        id: generateId(),
        front: front.trim(),
        back: back.trim(),
        createdAt: Date.now(),
        updatedAt: Date.now()
    };

    if (!state.cardsByDeckId[state.activeDeckId]) {
        state.cardsByDeckId[state.activeDeckId] = [];
    }

    state.cardsByDeckId[state.activeDeckId].push(card);
    
    persistState();
    render();
}

function updateCard(cardId: string, front: string, back: string): void {
    if (!state.activeDeckId) return;

    const cards = state.cardsByDeckId[state.activeDeckId];
    const card = cards.find(c => c.id === cardId);

    if (card) {
        card.front = front.trim();
        card.back = back.trim();
        card.updatedAt = Date.now();
        
        persistState();
        render();
    }
}

function deleteCard(cardId: string): void {
    if (!state.activeDeckId) return;

    const cards = state.cardsByDeckId[state.activeDeckId];
    const cardIndex = cards.findIndex(c => c.id === cardId);

    if (cardIndex === -1) return;

    if (!confirm('Delete this card?')) return;

    cards.splice(cardIndex, 1);

    // Adjust active card index if needed
    if (state.ui.activeCardIndex >= cards.length) {
        state.ui.activeCardIndex = Math.max(0, cards.length - 1);
    }

    persistState();
    render();
}

// ========================================
// Study Mode Functions
// ========================================
function handleFlipCard(): void {
    state.ui.isCardFlipped = !state.ui.isCardFlipped;
    renderCardArea();
}

function handlePrevCard(): void {
    const cards = getFilteredCards();
    if (!cards || cards.length === 0) return;

    state.ui.activeCardIndex = (state.ui.activeCardIndex - 1 + cards.length) % cards.length;
    state.ui.isCardFlipped = false;
    renderCardArea();
}

function handleNextCard(): void {
    const cards = getFilteredCards();
    if (!cards || cards.length === 0) return;

    state.ui.activeCardIndex = (state.ui.activeCardIndex + 1) % cards.length;
    state.ui.isCardFlipped = false;
    renderCardArea();
}

function handleShuffle(): void {
    const cards = getActiveCards();
    if (!cards || cards.length === 0) return;

    state.ui.isShuffled = !state.ui.isShuffled;

    if (state.ui.isShuffled) {
        // Create shuffled indices
        shuffledIndices = Array.from({ length: cards.length }, (_, i) => i);
        for (let i = shuffledIndices.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffledIndices[i], shuffledIndices[j]] = [shuffledIndices[j], shuffledIndices[i]];
        }
        state.ui.activeCardIndex = 0;
    } else {
        shuffledIndices = [];
        state.ui.activeCardIndex = 0;
    }

    state.ui.isCardFlipped = false;
    render();
}

// ========================================
// Helper Functions
// ========================================
function getActiveCards(): Card[] | null {
    if (!state.activeDeckId) return null;
    return state.cardsByDeckId[state.activeDeckId] || [];
}

function getFilteredCards(): Card[] | null {
    const cards = getActiveCards();
    if (!cards) return null;

    if (!state.ui.searchQuery) {
        if (state.ui.isShuffled && shuffledIndices.length > 0) {
            return shuffledIndices.map(i => cards[i]);
        }
        return cards;
    }

    // Filter by search query
    const query = state.ui.searchQuery.toLowerCase();
    const filtered = cards.filter(c => 
        c.front.toLowerCase().includes(query) || 
        c.back.toLowerCase().includes(query)
    );

    return filtered;
}

function getCurrentCard(): Card | null {
    const cards = getFilteredCards();
    if (!cards || cards.length === 0 || state.ui.activeCardIndex >= cards.length) {
        return null;
    }
    return cards[state.ui.activeCardIndex];
}

function getActiveDeck(): Deck | null {
    if (!state.activeDeckId) return null;
    return state.decks.find(d => d.id === state.activeDeckId) || null;
}

function persistState(): void {
    saveState(state.decks, state.cardsByDeckId, state.activeDeckId);
}

// ========================================
// Modal Functions
// ========================================
function openModal(title: string, bodyHTML: string): void {
    state.ui.isModalOpen = true;

    const modal = document.getElementById('modal-overlay');
    const modalTitle = document.getElementById('modal-title');
    const modalBody = document.getElementById('modal-body');

    if (modal && modalTitle && modalBody) {
        modalTitle.textContent = title;
        modalBody.innerHTML = bodyHTML;
        modal.style.display = 'flex';

        // Focus first input
        setTimeout(() => {
            const firstInput = modalBody.querySelector<HTMLInputElement>('input, textarea');
            firstInput?.focus();
        }, 100);
    }
}

function closeModal(): void {
    state.ui.isModalOpen = false;

    const modal = document.getElementById('modal-overlay');
    if (modal) {
        modal.style.display = 'none';
    }
}

function openNewDeckModal(): void {
    const bodyHTML = `
        <form id="deck-form">
            <div class="form-group">
                <label for="deck-name" class="form-label">Deck Name</label>
                <input 
                    type="text" 
                    id="deck-name" 
                    class="form-input" 
                    placeholder="e.g., Spanish Vocabulary"
                    required
                    autofocus>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-text" onclick="window.app.closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">Create Deck</button>
            </div>
        </form>
    `;

    openModal('Create New Deck', bodyHTML);

    // Handle form submission
    document.getElementById('deck-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('deck-name') as HTMLInputElement;
        const name = input.value.trim();
        
        if (name) {
            createDeck(name);
            closeModal();
        }
    });
}

function openEditDeckModal(): void {
    const deck = getActiveDeck();
    if (!deck) return;

    const bodyHTML = `
        <form id="edit-deck-form">
            <div class="form-group">
                <label for="edit-deck-name" class="form-label">Deck Name</label>
                <input 
                    type="text" 
                    id="edit-deck-name" 
                    class="form-input" 
                    value="${escapeHtml(deck.name)}"
                    required
                    autofocus>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-text" onclick="window.app.closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">Save Changes</button>
            </div>
        </form>
    `;

    openModal('Edit Deck', bodyHTML);

    // Handle form submission
    document.getElementById('edit-deck-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('edit-deck-name') as HTMLInputElement;
        const name = input.value.trim();
        
        if (name && deck) {
            updateDeck(deck.id, name);
            closeModal();
        }
    });
}

function openNewCardModal(): void {
    const bodyHTML = `
        <form id="card-form">
            <div class="form-group">
                <label for="card-front" class="form-label">Front (Question)</label>
                <textarea 
                    id="card-front" 
                    class="form-textarea" 
                    placeholder="e.g., What is the capital of France?"
                    required
                    autofocus></textarea>
            </div>
            <div class="form-group">
                <label for="card-back" class="form-label">Back (Answer)</label>
                <textarea 
                    id="card-back" 
                    class="form-textarea" 
                    placeholder="e.g., Paris"
                    required></textarea>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-text" onclick="window.app.closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">Create Card</button>
            </div>
        </form>
    `;

    openModal('Create New Card', bodyHTML);

    // Handle form submission
    document.getElementById('card-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const frontInput = document.getElementById('card-front') as HTMLTextAreaElement;
        const backInput = document.getElementById('card-back') as HTMLTextAreaElement;
        
        const front = frontInput.value.trim();
        const back = backInput.value.trim();
        
        if (front && back) {
            createCard(front, back);
            closeModal();
        }
    });
}

function openEditCardModal(card: Card): void {
    const bodyHTML = `
        <form id="edit-card-form">
            <div class="form-group">
                <label for="edit-card-front" class="form-label">Front (Question)</label>
                <textarea 
                    id="edit-card-front" 
                    class="form-textarea" 
                    required
                    autofocus>${escapeHtml(card.front)}</textarea>
            </div>
            <div class="form-group">
                <label for="edit-card-back" class="form-label">Back (Answer)</label>
                <textarea 
                    id="edit-card-back" 
                    class="form-textarea" 
                    required>${escapeHtml(card.back)}</textarea>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-danger" id="delete-card-btn-modal">Delete Card</button>
                <div style="flex: 1;"></div>
                <button type="button" class="btn btn-text" onclick="window.app.closeModal()">Cancel</button>
                <button type="submit" class="btn btn-primary">Save Changes</button>
            </div>
        </form>
    `;

    openModal('Edit Card', bodyHTML);

    // Handle form submission
    document.getElementById('edit-card-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const frontInput = document.getElementById('edit-card-front') as HTMLTextAreaElement;
        const backInput = document.getElementById('edit-card-back') as HTMLTextAreaElement;
        
        const front = frontInput.value.trim();
        const back = backInput.value.trim();
        
        if (front && back) {
            updateCard(card.id, front, back);
            closeModal();
        }
    });

    // Handle delete
    document.getElementById('delete-card-btn-modal')?.addEventListener('click', () => {
        deleteCard(card.id);
        closeModal();
    });
}

function handleDeleteDeck(): void {
    if (state.activeDeckId) {
        deleteDeck(state.activeDeckId);
    }
}

// ========================================
// Rendering Functions
// ========================================
function render(): void {
    renderDecksList();
    renderDeckHeader();
    renderCardArea();
    renderToolbar();
}

function renderDecksList(): void {
    const decksList = document.getElementById('decks-list');
    if (!decksList) return;

    if (state.decks.length === 0) {
        decksList.innerHTML = `
            <div class="empty-state-sidebar">
                <p>No decks yet.<br>Create your first deck!</p>
            </div>
        `;
        return;
    }

    decksList.innerHTML = state.decks.map(deck => {
        const cardCount = (state.cardsByDeckId[deck.id] || []).length;
        const isActive = deck.id === state.activeDeckId;

        return `
            <div 
                class="deck-item ${isActive ? 'active' : ''}" 
                data-deck-id="${deck.id}"
                role="button"
                tabindex="0"
                aria-label="${escapeHtml(deck.name)}, ${cardCount} cards">
                <span class="deck-name">${escapeHtml(deck.name)}</span>
                <span class="deck-count">${cardCount}</span>
            </div>
        `;
    }).join('');
}

function renderDeckHeader(): void {
    const deckTitle = document.getElementById('deck-title');
    const cardCounter = document.getElementById('card-counter');
    const editBtn = document.getElementById('edit-deck-btn');
    const deleteBtn = document.getElementById('delete-deck-btn');

    const deck = getActiveDeck();
    const cards = getActiveCards();

    if (!deck || !cards) {
        if (deckTitle) deckTitle.textContent = 'Select a deck';
        if (cardCounter) cardCounter.textContent = '';
        if (editBtn) editBtn.style.display = 'none';
        if (deleteBtn) deleteBtn.style.display = 'none';
        return;
    }

    if (deckTitle) deckTitle.textContent = deck.name;
    if (cardCounter) {
        const filteredCards = getFilteredCards();
        const totalCards = cards.length;
        const displayCount = filteredCards?.length || 0;
        
        if (state.ui.searchQuery) {
            cardCounter.textContent = `${displayCount} of ${totalCards} cards`;
        } else {
            cardCounter.textContent = `${totalCards} card${totalCards !== 1 ? 's' : ''}`;
        }
    }
    if (editBtn) editBtn.style.display = 'inline-flex';
    if (deleteBtn) deleteBtn.style.display = 'inline-flex';
}

function renderToolbar(): void {
    const shuffleBtn = document.getElementById('shuffle-btn');
    const newCardBtn = document.getElementById('new-card-btn');

    const hasActiveDeck = state.activeDeckId !== null;
    const cards = getActiveCards();
    const hasCards = cards && cards.length > 0;

    if (shuffleBtn) {
        shuffleBtn.style.display = hasCards ? 'inline-flex' : 'none';
        shuffleBtn.textContent = state.ui.isShuffled ? '🔀 Unshuffle' : '🔀 Shuffle';
    }

    if (newCardBtn) {
        newCardBtn.style.display = hasActiveDeck ? 'inline-flex' : 'none';
    }
}

function renderCardArea(): void {
    const cardArea = document.getElementById('card-area');
    const studyControls = document.getElementById('study-controls');

    if (!cardArea) return;

    const cards = getFilteredCards();
    const deck = getActiveDeck();

    // No active deck
    if (!deck) {
        cardArea.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📚</div>
                <h3 class="empty-state-title">Welcome to Flashcards!</h3>
                <p class="empty-state-text">Create a deck to get started</p>
            </div>
        `;
        if (studyControls) studyControls.style.display = 'none';
        return;
    }

    // No cards in deck
    if (!cards || cards.length === 0) {
        const message = state.ui.searchQuery 
            ? `No cards match "${escapeHtml(state.ui.searchQuery)}"`
            : 'No cards yet';
        const subtext = state.ui.searchQuery
            ? 'Try a different search term'
            : 'Click "New Card" to add your first card';

        cardArea.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📝</div>
                <h3 class="empty-state-title">${message}</h3>
                <p class="empty-state-text">${subtext}</p>
            </div>
        `;
        if (studyControls) studyControls.style.display = 'none';
        return;
    }

    // Render current card
    const currentCard = getCurrentCard();
    if (!currentCard) {
        cardArea.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">⚠️</div>
                <h3 class="empty-state-title">Card not found</h3>
                <p class="empty-state-text">Try reloading the page</p>
            </div>
        `;
        if (studyControls) studyControls.style.display = 'none';
        return;
    }

    const cardIndex = state.ui.activeCardIndex + 1;
    const totalCards = cards.length;

    cardArea.innerHTML = `
        <div class="card-container">
            <div class="card ${state.ui.isCardFlipped ? 'is-flipped' : ''}" 
                 role="button" 
                 tabindex="0"
                 aria-label="Flashcard ${cardIndex} of ${totalCards}, click to flip"
                 data-card-id="${currentCard.id}">
                <div class="card-face card-face-front">
                    <span class="card-label">Front</span>
                    <div class="card-text">${escapeHtml(currentCard.front)}</div>
                </div>
                <div class="card-face card-face-back">
                    <span class="card-label">Back</span>
                    <div class="card-text">${escapeHtml(currentCard.back)}</div>
                </div>
            </div>
        </div>
        <div style="text-align: center; margin-top: 1rem; color: var(--text-secondary);">
            Card ${cardIndex} of ${totalCards}
            ${state.ui.isShuffled ? '(Shuffled)' : ''}
        </div>
    `;

    // Add click handler to card for flip and edit
    const cardElement = cardArea.querySelector('.card');
    cardElement?.addEventListener('click', (e) => {
        // Check if it's a double-click for edit
        if ((e as MouseEvent).detail === 2) {
            openEditCardModal(currentCard);
        } else {
            handleFlipCard();
        }
    });

    // Show study controls
    if (studyControls) studyControls.style.display = 'flex';

    // Update button states
    const prevBtn = document.getElementById('prev-btn') as HTMLButtonElement | null;
    const nextBtn = document.getElementById('next-btn') as HTMLButtonElement | null;

    if (prevBtn) prevBtn.disabled = false;
    if (nextBtn) nextBtn.disabled = false;
}

// ========================================
// Utility Functions
// ========================================
function escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ========================================
// Export public API (for inline handlers)
// ========================================
(window as any).app = {
    closeModal,
    openNewDeckModal,
    openEditDeckModal,
    openNewCardModal
};

// ========================================
// Initialize App on DOM Load
// ========================================
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
