// /registry.json: the registry exactly as the release ships it (the wheel's copy stays the source
// of truth; spec section 10).
import raw from '../data/generated/registry-shipped.json?raw';

export const GET = () => new Response(raw, { headers: { 'content-type': 'application/json' } });
