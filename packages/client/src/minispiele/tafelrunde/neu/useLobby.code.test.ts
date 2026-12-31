import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const { tischPerCode, beitretenPerCode } = vi.hoisted(() => ({
  tischPerCode: vi.fn(),
  beitretenPerCode: vi.fn(),
}));

vi.mock('../../../api', () => ({
  ApiError: class ApiError extends Error {},
  api: { tischPerCode, beitretenPerCode, aktiveSpieler: () => Promise.resolve({ aktiv: 0 }) },
}));

import { useLobby } from './useLobby';

afterEach(() => {
  vi.clearAllMocks();
});

it.each([
  ['tafelrunde', 't9', null],
  ['kegeln', null, 'Dieser Code gehört zu einem Tisch für Pinguin-Kegeln.'],
])('ein Code für einen Tisch mit %s', async (gameId, tischId, fehler) => {
  tischPerCode.mockResolvedValue({ gameId });
  beitretenPerCode.mockResolvedValue({ tableId: 't9' });
  const { result } = renderHook(() => useLobby(null, false));
  act(() => result.current.beitreten.setCode('K7X9MQ'));
  await act(async () => { await result.current.treteBeiPerCode(); });
  expect(tischPerCode).toHaveBeenCalledWith('K7X9MQ');
  expect(beitretenPerCode).toHaveBeenCalledTimes(tischId ? 1 : 0);
  expect(result.current.tischId).toBe(tischId);
  expect(result.current.fehler).toBe(fehler);
});
