import { createContext } from '@lit/context';
import type { HeaderState } from '../controllers/header-state.js';
import type { StateController } from '../controllers/state.js';
import type { BaseColumnConfiguration } from './types.js';

const COLUMN_CONTEXT = Symbol('Column context');
const STATE_CONTEXT = Symbol('Grid state context');
const HEADER_CONTEXT = Symbol('Header state context');

const COLUMN_UPDATE_CONTEXT =
  createContext<(config: BaseColumnConfiguration<object>) => void>(COLUMN_CONTEXT);
const GRID_STATE_CONTEXT = createContext<StateController<any>>(STATE_CONTEXT);
const HEADER_STATE_CONTEXT = createContext<HeaderState<any>>(HEADER_CONTEXT);

export { COLUMN_UPDATE_CONTEXT, GRID_STATE_CONTEXT, HEADER_STATE_CONTEXT };
