import { beforeEach, describe, expect, it } from 'vitest';
import { useActionStore } from './useActionStore';

const initialState = {
  selectedAction: '',
  startIndex: '',
  endIndex: '',
  actionFrom: '',
  actionTo: '',
  indexOffset: 0,
};

describe('useActionStore', () => {
  beforeEach(() => {
    useActionStore.getState().resetActionState();
  });

  it('starts with the expected initial state', () => {
    expect(useActionStore.getState()).toMatchObject(initialState);
  });

  it('updates every field independently', () => {
    const actions = useActionStore.getState();
    actions.setSelectedAction('rename');
    actions.setStartIndex('2');
    actions.setEndIndex('5');
    actions.setActionFrom('old');
    actions.setActionTo('new');
    actions.setIndexOffset(3);

    expect(useActionStore.getState()).toMatchObject({
      selectedAction: 'rename',
      startIndex: '2',
      endIndex: '5',
      actionFrom: 'old',
      actionTo: 'new',
      indexOffset: 3,
    });
  });

  it('resets all fields to their initial values', () => {
    const actions = useActionStore.getState();
    actions.setSelectedAction('delete-duplicated');
    actions.setActionFrom('a');
    actions.setActionTo('b');
    actions.setIndexOffset(4);

    actions.resetActionState();

    expect(useActionStore.getState()).toMatchObject(initialState);
  });
});
