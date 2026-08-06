import { create } from 'zustand';

export const useChatStore = create((set) => ({
    messages: [], // Chat messages ki list

    // Naya message add karne ka function
    addMessage: (msg) => set((state) => ({
        messages: [...state.messages, msg]
    })),

    // Puraani chat clear karne ka function
    clearMessages: () => set({ messages: [] })
}));