import './shared/setup.js';
import { html, render } from 'lit';
import { PAGES, pageUrl } from './shared/pages.js';

render(
  html`
    <demo-shell>
      <ul>
        ${PAGES.map(
          ({ href, title, description }) => html`
            <li>
              <a href=${pageUrl(href)}>${title}</a>
              <p>${description}</p>
            </li>
          `
        )}
      </ul>
    </demo-shell>
  `,
  document.body
);
