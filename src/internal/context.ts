import { createContext } from '@lit/context';
import type { HeaderState } from '../controllers/header-state.js';
import type { BaseColumnConfiguration } from './types.js';

const COLUMN_CONTEXT = Symbol('Column context');
const HEADER_CONTEXT = Symbol('Header state context');

const COLUMN_UPDATE_CONTEXT =
  createContext<(config: BaseColumnConfiguration<object>) => void>(COLUMN_CONTEXT);
const HEADER_STATE_CONTEXT = createContext<HeaderState<any>>(HEADER_CONTEXT);

export { COLUMN_UPDATE_CONTEXT, HEADER_STATE_CONTEXT };
