import { db } from '../db';

export async function trackEvent(userId: string | null, eventName: string, metadata: any = {}) {
    try {
        await db.query(`
            INSERT INTO analytics_events (user_id, event_name, metadata)
            VALUES ($1, $2, $3)
        `, [userId, eventName, JSON.stringify(metadata)]);
    } catch (err) {
        console.error(`[Analytics] Failed to track event ${eventName}:`, err);
    }
}

export async function updateUserActivity(userId: string) {
    try {
        await db.query(`
            UPDATE users SET last_active_at = now() WHERE id = $1
        `, [userId]);
    } catch (err) {
        console.error(`[Analytics] Failed to update activity for user ${userId}:`, err);
    }
}

export async function getProjectStats() {
    const stats = await db.query('SELECT * FROM app_project_stats()');
    return stats.rows[0];
}
