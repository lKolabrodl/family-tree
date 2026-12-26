import '@testing-library/jest-dom/jest-globals';
import {TextEncoder} from 'node:util';

// Браузерные API, которых нет в jsdom.
Object.assign(globalThis, {
  TextEncoder,
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
});

Element.prototype.scrollIntoView ??= () => {};
Element.prototype.setPointerCapture ??= () => {};
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function () {
  this.open = false;
};
