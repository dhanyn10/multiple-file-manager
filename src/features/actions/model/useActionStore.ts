import { create } from 'zustand';

export interface ActionsState {
  selectedAction: string;
  startIndex: string;
  endIndex: string;
  actionFrom: string;
  actionTo: string;
  indexOffset: number;
}

const initialState: ActionsState = {
  selectedAction: '',
  startIndex: '',
  endIndex: '',
  actionFrom: '',
  actionTo: '',
  indexOffset: 0,
};

interface ActionStore extends ActionsState {
  setSelectedAction: (value: string) => void;
  setStartIndex: (value: string) => void;
  setEndIndex: (value: string) => void;
  setActionFrom: (value: string) => void;
  setActionTo: (value: string) => void;
  setIndexOffset: (value: number) => void;
  resetActionState: () => void;
}

export const useActionStore = create<ActionStore>((set) => ({
  ...initialState,
  setSelectedAction: (selectedAction) => set({ selectedAction }),
  setStartIndex: (startIndex) => set({ startIndex }),
  setEndIndex: (endIndex) => set({ endIndex }),
  setActionFrom: (actionFrom) => set({ actionFrom }),
  setActionTo: (actionTo) => set({ actionTo }),
  setIndexOffset: (indexOffset) => set({ indexOffset }),
  resetActionState: () => set(initialState),
}));
