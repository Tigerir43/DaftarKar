import { create } from 'zustand';
import type { FormRequest } from '@/components/forms/types';

interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => unknown;
}

interface UIState {
  forms: FormRequest[];
  searchOpen: boolean;
  quickAddOpen: boolean;
  mobileNavOpen: boolean;
  notificationsOpen: boolean;
  confirm: ConfirmRequest | null;
  openForm: (req: FormRequest) => void;
  closeForm: (uid?: string) => void;
  setSearchOpen: (open: boolean) => void;
  setQuickAddOpen: (open: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
  setNotificationsOpen: (open: boolean) => void;
  askConfirm: (req: ConfirmRequest) => void;
  closeConfirm: () => void;
}

export const useUI = create<UIState>((set) => ({
  forms: [],
  searchOpen: false,
  quickAddOpen: false,
  mobileNavOpen: false,
  notificationsOpen: false,
  confirm: null,
  // forms stack so a form can open a nested form (e.g. "new customer" from inside the project form)
  openForm: (req) => set((s) => ({ forms: [...s.forms, { ...req, _uid: Math.random().toString(36).slice(2) }], quickAddOpen: false, searchOpen: false, notificationsOpen: false })),
  closeForm: (uid) => set((s) => ({ forms: uid == null ? s.forms.slice(0, -1) : s.forms.filter((f) => f._uid !== uid) })),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setQuickAddOpen: (quickAddOpen) => set({ quickAddOpen }),
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
  setNotificationsOpen: (notificationsOpen) => set({ notificationsOpen }),
  askConfirm: (confirm) => set({ confirm }),
  closeConfirm: () => set({ confirm: null }),
}));

export const openForm = (req: FormRequest) => useUI.getState().openForm(req);
export const askConfirm = (req: ConfirmRequest) => useUI.getState().askConfirm(req);
