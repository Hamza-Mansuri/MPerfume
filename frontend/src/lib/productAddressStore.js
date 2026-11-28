/**
 * Local & Persistent Storage for Motiwala Shop Floor Product Addresses
 * Allows the shop owner to assign or update physical coordinates (Zone, Rack, Shelf, Box, Notes)
 * for any product, synchronizing across Locator, Supplier manifests, and Address Manager.
 */

const STORAGE_KEY = 'motiwala_shop_product_addresses';

export const SHOP_ZONES = [
  'Main Showroom Counter',
  'Prestige Oud Showcase',
  'Attar Crystal Cabinet',
  'Fragrance Wall Rack A',
  'Fragrance Wall Rack B',
  'Haute Distillation Reserve',
  'Back Storage Vault',
  'Packaging & Dispatch Desk',
];

export function getCustomAddresses() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (err) {
    console.warn('Could not read product addresses from localStorage', err);
    return {};
  }
}

export function saveProductAddress(productKey, addressData) {
  try {
    const map = getCustomAddresses();
    map[productKey] = {
      ...map[productKey],
      ...addressData,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    // Dispatch event so any open view/page updates immediately without manual reload
    window.dispatchEvent(new CustomEvent('motiwala-address-changed', { detail: { productKey, addressData } }));
    return true;
  } catch (err) {
    console.error('Failed to save product address', err);
    return false;
  }
}

export function applyCustomAddresses(products = []) {
  const customMap = getCustomAddresses();
  return products.map((p) => {
    const key = p.slug || p.id || p.code || p.supplierCode;
    const custom = customMap[key] || customMap[p.code] || customMap[p.supplierCode] || customMap[p.name];
    if (!custom) {
      return {
        ...p,
        shopLocation: p.shopLocation || `${p.zone || 'Main Showroom Counter'} · ${p.rackNo || 'Rack 01'} · ${p.shelfNo || 'Shelf 01'} · ${p.boxNo || 'Box 01'}`,
        hasCustomAddress: false,
      };
    }
    const zone = custom.zone || p.zone || 'Main Showroom Counter';
    const rackNo = custom.rackNo || p.rackNo || 'Rack 01';
    const shelfNo = custom.shelfNo || p.shelfNo || 'Shelf 01';
    const boxNo = custom.boxNo || p.boxNo || 'Box 01';
    const addressNotes = custom.addressNotes ?? p.addressNotes ?? '';

    return {
      ...p,
      zone,
      rackNo,
      shelfNo,
      boxNo,
      addressNotes,
      shopLocation: `${zone} · ${rackNo} · ${shelfNo} · ${boxNo}`,
      hasCustomAddress: true,
      lastAddressUpdate: custom.updatedAt,
    };
  });
}
