/**
 * A shared event drawn as its link preview: the picture messengers show above the link. The layout
 * is a tree of elements with inline styles: Satori turns it into SVG, resvg draws it, and MozJPEG
 * packs it. A JPEG, not a PNG: the gradient background makes a PNG of about 500 KB, too heavy for
 * WhatsApp's previews; the JPEG is about 60 KB.
 *
 * A Worker cannot compile WebAssembly at run time: resvg and MozJPEG get their modules from the
 * caller, which imports them with its code (see eventImageRoute.ts); Satori comes in the build of
 * @cf-wasm/satori, which loads its own module that way.
 */
import { satori, type Font } from '@cf-wasm/satori';
import encodeJpeg, { init as initJpeg } from '@jsquash/jpeg/encode.js';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { createElement, type CSSProperties, type ReactNode } from 'react';

import type { SharedEventRow } from '../src/seoMetadata';

export const EVENT_IMAGE_WIDTH = 1200;
export const EVENT_IMAGE_HEIGHT = 630;

/**
 * Lines in the cities' panel: the picture is seen about 300 pixels wide, four times smaller, so its
 * text has to be large and short. A title longer than ONE_LINE_TITLE_LENGTH takes two lines and
 * leaves the panel one line less. Cities that do not fit are counted on the last line: "+3".
 */
const MAX_PANEL_LINES = 5;
const ONE_LINE_TITLE_LENGTH = 28;
const MAX_TITLE_LENGTH = 56;
const JPEG_QUALITY = 88;
const MAX_NAME_LENGTH = 22;

/** The colors of the site's icon: one in each corner, over a grey-blue base. */
const BACKGROUND = [
  'radial-gradient(circle at 0% 0%, rgba(255, 90, 95, 1) 0%, rgba(255, 90, 95, 0) 70%)',
  'radial-gradient(circle at 100% 0%, rgba(253, 183, 31, 1) 0%, rgba(253, 183, 31, 0) 70%)',
  'radial-gradient(circle at 0% 100%, rgba(77, 124, 254, 1) 0%, rgba(77, 124, 254, 0) 70%)',
  'radial-gradient(circle at 100% 100%, rgba(6, 214, 160, 1) 0%, rgba(6, 214, 160, 0) 70%)',
].join(', ');

/** The white mark of the site's icon: a pin with a clock. */
const LOGO_PATH = 'M32,59c-7.6-7.7-18-26.1-18-36S22.1,5,32,5s18,8.1,18,18-10,28.3-18,36ZM32,8.5c-8,0-14.4,6.2-14.4,13.9s6.4,13.9,14.4,13.9,14.4-6.2,14.4-13.9-6.4-13.9-14.4-13.9ZM38.2,17.8l-4.4,4.3c0,.1,0,.2,0,.3,0,1-.8,1.7-1.8,1.7s-1.8-.8-1.8-1.7,0-.2,0-.2l-2.3-2.2c-.5-.4-.5-1.2,0-1.6.5-.4,1.2-.4,1.6,0l2.4,2.3,4.6-4.4c.5-.4,1.2-.4,1.6,0,.5.4.5,1.2,0,1.6Z';

export type EventImageContent = {
  title: string;
  date: string;
  rows: SharedEventRow[];
};

export type EventImageResources = {
  resvgWasm: WebAssembly.Module | ArrayBuffer | Uint8Array;
  jpegWasm: WebAssembly.Module;
  /** Inter: 400 for the cities, 600 for the hours and the date, 700 for the title. */
  fonts: { weight: 400 | 600 | 700; data: ArrayBuffer }[];
};

function shorten(text: string, length: number) {
  return text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;
}

function element(type: string, style: CSSProperties, ...children: ReactNode[]) {
  return createElement(type, { style }, ...children);
}

function getRow({ name, time, otherDay }: SharedEventRow, index: number) {
  return createElement(
    'div',
    {
      key: index,
      style: {
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 32,
      },
    },
    element('div', { fontSize: 40, fontWeight: 400 }, shorten(name, MAX_NAME_LENGTH)),
    element(
      'div',
      { display: 'flex', alignItems: 'baseline', gap: 14, fontSize: 40, fontWeight: 600 },
      time,
      otherDay ? element('div', { fontSize: 28, fontWeight: 400, opacity: 0.8 }, otherDay) : null,
    ),
  );
}

/** The picture as Satori's elements: the title and the date, then a panel with the cities. */
export function getEventImageElement({ title, date, rows }: EventImageContent) {
  const lines = title.length > ONE_LINE_TITLE_LENGTH ? MAX_PANEL_LINES - 1 : MAX_PANEL_LINES;
  const shown = rows.length > lines ? rows.slice(0, lines - 1) : rows;
  const hiddenCount = rows.length - shown.length;

  return element(
    'div',
    {
      width: EVENT_IMAGE_WIDTH,
      height: EVENT_IMAGE_HEIGHT,
      display: 'flex',
      backgroundColor: '#7b8c95',
      backgroundImage: BACKGROUND,
      color: '#fff',
      fontFamily: 'Inter',
    },
    element(
      'div',
      {
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        margin: '48px 72px 52px',
      },
      element(
        'div',
        { display: 'flex', alignItems: 'center', gap: 14, fontSize: 30, fontWeight: 600 },
        createElement(
          'svg',
          { width: 40, height: 40, viewBox: '0 0 64 64' },
          createElement('path', { d: LOGO_PATH, fill: '#fff', fillRule: 'evenodd' }),
        ),
        'TimeCross',
      ),
      element(
        'div',
        { display: 'flex', marginTop: 24, fontSize: 64, fontWeight: 700, lineHeight: 1.05 },
        shorten(title, MAX_TITLE_LENGTH),
      ),
      element('div', { display: 'flex', margin: '10px 0 20px', fontSize: 36, fontWeight: 600, opacity: 0.9 }, date),
      element(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          marginTop: 'auto',
          padding: '20px 36px',
          borderRadius: 28,
          backgroundColor: 'rgba(255, 255, 255, 0.2)',
        },
        ...shown.map(getRow),
        hiddenCount > 0 ? element('div', { fontSize: 32, fontWeight: 600, opacity: 0.85 }, `+${hiddenCount}`) : null,
      ),
    ),
  );
}

let ready: Promise<void> | null = null;

/** Starts the libraries once per Worker instance. */
function initialize(resources: EventImageResources) {
  ready ??= Promise.all([
    initWasm(resources.resvgWasm),
    // Its types know only the options argument; the module comes first.
    (initJpeg as unknown as (module: WebAssembly.Module) => Promise<void>)(resources.jpegWasm),
  ]).then(() => undefined);

  return ready;
}

/** The picture of an event, as JPEG bytes. */
export async function renderEventImage(content: EventImageContent, resources: EventImageResources) {
  await initialize(resources);

  const fonts: Font[] = resources.fonts.map(({ weight, data }) => ({
    name: 'Inter',
    data,
    weight,
    style: 'normal',
  }));
  const svg = await satori(getEventImageElement(content), {
    width: EVENT_IMAGE_WIDTH,
    height: EVENT_IMAGE_HEIGHT,
    fonts,
  });

  const image = new Resvg(svg, { fitTo: { mode: 'width', value: EVENT_IMAGE_WIDTH } }).render();
  // The encoder reads only the pixels and the size: a Worker has no ImageData of its own.
  const pixels = { data: new Uint8ClampedArray(image.pixels), width: image.width, height: image.height } as ImageData;

  return encodeJpeg(pixels, { quality: JPEG_QUALITY });
}
