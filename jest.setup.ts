import '@testing-library/jest-dom/jest-globals';

// Браузерные API, которых нет в jsdom.
Object.assign(globalThis, {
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
