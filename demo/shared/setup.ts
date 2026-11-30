/** Registers every element the demo pages use. Import first on each page. */
import {
  defineComponents,
  IgcAvatarComponent,
  IgcBadgeComponent,
  IgcButtonComponent,
  IgcButtonGroupComponent,
  IgcCheckboxComponent,
  IgcInputComponent,
  IgcRatingComponent,
  IgcSelectComponent,
  IgcSliderComponent,
  IgcSwitchComponent,
  IgcToggleButtonComponent,
} from 'igniteui-webcomponents';
import { IgcGridLite } from '../../src/index.js';
import './event-log.js';
import './json-view.js';
import './shell.js';

defineComponents(
  IgcAvatarComponent,
  IgcBadgeComponent,
  IgcButtonComponent,
  IgcButtonGroupComponent,
  IgcCheckboxComponent,
  IgcInputComponent,
  IgcRatingComponent,
  IgcSelectComponent,
  IgcSliderComponent,
  IgcSwitchComponent,
  IgcToggleButtonComponent
);

IgcGridLite.register();
