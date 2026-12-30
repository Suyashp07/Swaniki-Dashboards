import { handleApiRequest } from '../server/router.mjs';

export const config = {
  maxDuration: 60,
};

export default async function handler(req, res) {
  return handleApiRequest(req, res);
}
