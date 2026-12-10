# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
delegated: static HTML/CSS/vanilla JS installable PWA, no build step, hosted on GitHub Pages ($0). IndexedDB for data and photos; service worker for offline. Chosen because it installs on both iOS (Safari) and Android (Chrome) from one codebase and costs nothing. (Inferred from the brief: "que funcione con y sin internet, que no me cueste, hecha en un repositorio GitHub".)

## Users
Luis (Android) and his partner (iPhone), a couple searching for a place to live across several Mexican states. They browse real-estate portals, Facebook and WhatsApp, and need one tidy personal place to save each house for rent or plot of land for sale they find, then compare and decide together.

## Product Purpose
A private catalog of candidate properties. Success: any listing they saw can be found again in seconds, grouped by state, filtered by price in MXN, with its photos, original link, contact, key features and location on a map.

## Positioning
Not a portal. It holds only the couple's own shortlist, with their notes and status, from any source, and it works with no signal (visiting a plot in the countryside).

## Operating Context
Used one-handed on a phone, often outdoors during visits or in bed scrolling portals. Listings are pasted from inmuebles24, Vivanuncios, Lamudi, Mercado Libre, Facebook Marketplace, etc. Shared between both phones by exporting a file (WhatsApp) — inferred default, confirmation pending.

## Capabilities and Constraints
- Two kinds: casa en renta, terreno en venta.
- Fields: título, tipo, precio MXN, estado, ciudad/colonia, link del anuncio, fotos, recámaras, baños, estacionamientos, m² construcción, m² terreno, mascotas, amueblada, contacto (nombre, teléfono), ubicación (mapa), notas, estatus, favorita.
- Must work offline and cost $0 MXN. No accounts, no server.
- Map tiles load only with internet; location data itself is stored offline.

## Evidence on Hand
No real listings yet; the app ships empty with an optional sample loader labeled as example data.

## Product Principles
1. Capture in under a minute: paste link, price, state, a few photos.
2. Organized by state first, price second.
3. Their data stays on their phones.
4. Calm and clear over flashy.
