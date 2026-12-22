// Paid tools with an API. To add one, write a file like fal-pixverse.js and list it here.
//
// Each provider exports:
//   id, name, keyName        keyName is the .env variable that holds its key
//   options                  { modes, aspects, resolutions, durations } the page may offer
//   price                    { source, checked } where the price came from, and when
//   estimate(settings)       -> { usd, basis }
//   validate(request)        -> an error message, or null
//   submit(request, key)     -> ref, any JSON value that poll() needs
//   poll(ref, key)           -> { status: 'working' | 'done' | 'failed', url?, error? }
import falPixverse from './fal-pixverse.js';

export const providers = [falPixverse];
