import { SupabaseClient } from '@supabase/supabase-js';
import { Request, Response, Router } from 'express';
import { getSupabaseAdmin } from '../services/supabase';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createBuyHandler(adminProvider: () => SupabaseClient = getSupabaseAdmin) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing Bearer authorization token' });
        return;
      }

      const token = authHeader.slice(7).trim();
      if (!token) {
        res.status(401).json({ error: 'Empty Bearer authorization token' });
        return;
      }

      const body = req.body as { itemId?: unknown } | null;
      const itemId = body?.itemId;

      if (typeof itemId !== 'string' || !UUID_REGEX.test(itemId)) {
        res.status(400).json({ error: 'Valid itemId UUID is required' });
        return;
      }

      const admin = adminProvider();
      const { data: userData, error: authError } = await admin.auth.getUser(token);

      if (authError || !userData?.user) {
        res.status(401).json({ error: 'Invalid or expired authentication token' });
        return;
      }

      // Call atomic PostgreSQL RPC restricted to service_role
      const { data: rpcResult, error: rpcError } = await admin.rpc('purchase_store_item', {
        p_user_id: userData.user.id,
        p_item_id: itemId,
      });

      if (rpcError) {
        console.error('purchase_store_item RPC error:', rpcError);
        res.status(500).json({ error: 'Failed to process purchase' });
        return;
      }

      const result = rpcResult as {
        ok: boolean;
        error?: string;
        newBalance?: number;
        itemId?: string;
        itemName?: string;
      };
      if (!result?.ok) {
        res.status(400).json({ error: result?.error || 'Purchase rejected' });
        return;
      }

      res.status(200).json({
        ok: true,
        newBalance: result.newBalance,
        itemId: result.itemId,
        itemName: result.itemName,
      });
    } catch (err) {
      console.error('POST /api/shop/buy unexpected error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  };
}

export function createShopRouter(adminProvider: () => SupabaseClient = getSupabaseAdmin): Router {
  const router = Router();
  router.post('/buy', createBuyHandler(adminProvider));
  return router;
}

export const shopRouter = createShopRouter();
