/**
 * DatabaseWriteQueue - Quản lý write operations tuần tự
 * Tránh transaction conflict khi multiple users/screens update cùng lúc
 * 
 * Ưu điểm:
 * - Transaction-safe (không xung đột)
 * - Scalable (hỗ trợ group chat, call group)
 * - Production-ready (proper error handling, metrics)
 */

export interface QueueItem {
  id: string;
  priority: 'high' | 'normal' | 'low';
  operation: () => Promise<void>;
  retries: number;
  createdAt: number;
}

export class DatabaseWriteQueue {
  private queue: QueueItem[] = [];
  private isProcessing = false;
  private stats = {
    totalProcessed: 0,
    totalFailed: 0,
    totalRetried: 0,
    averageWaitTime: 0,
  };
  private maxRetries = 3;
  private nextRetryDelay = 1000; // ms

  /**
   * Thêm operation vào queue
   * @param id - Unique identifier cho operation (dùng debug)
   * @param operation - Async function chứa DB writes
   * @param priority - high (insert đầu), normal, low (insert cuối)
   */
  async enqueue(
    id: string,
    operation: () => Promise<void>,
    priority: 'high' | 'normal' | 'low' = 'normal'
  ): Promise<void> {
    const queueItem: QueueItem = {
      id,
      priority,
      operation,
      retries: 0,
      createdAt: Date.now(),
    };

    // Insert theo priority (high priority vào đầu)
    if (priority === 'high') {
      this.queue.unshift(queueItem);
      console.log(`[DBQueue] 🔴 HIGH priority queued: ${id} (size: ${this.queue.length})`);
    } else if (priority === 'low') {
      this.queue.push(queueItem);
      console.log(`[DBQueue] 🟢 LOW priority queued: ${id} (size: ${this.queue.length})`);
    } else {
      this.queue.push(queueItem);
      console.log(`[DBQueue] 🟡 NORMAL priority queued: ${id} (size: ${this.queue.length})`);
    }

    // Bắt đầu process nếu chưa chạy
    if (!this.isProcessing) {
      this.processQueue();
    }
  }

  /**
   * Xử lý queue tuần tự (1 operation cùng lúc)
   * Tránh transaction conflict
   */
  private async processQueue(): Promise<void> {
    if (this.isProcessing) {
      return; // Đã chạy, đợi xong
    }

    this.isProcessing = true;
    console.log(`[DBQueue] 📊 Start processing queue (size: ${this.queue.length})`);

    while (this.queue.length > 0) {
      const item = this.queue.shift()!;
      const waitTime = Date.now() - item.createdAt;
      
      console.log(
        `[DBQueue] ⏳ Processing [${item.id}] ` +
        `(waited: ${waitTime}ms, retries: ${item.retries}/${this.maxRetries})`
      );

      try {
        // ✅ Chạy operation (transaction-safe vì tuần tự)
        await item.operation();
        
        console.log(`[DBQueue] ✅ Completed [${item.id}] (took: ${Date.now() - item.createdAt}ms)`);
        this.stats.totalProcessed++;
        
        // Update average wait time
        this.stats.averageWaitTime = 
          (this.stats.averageWaitTime + waitTime) / 2;

      } catch (error) {
        console.error(`[DBQueue] ❌ Error in [${item.id}]:`, error);

        // Retry logic với exponential backoff
        if (item.retries < this.maxRetries) {
          item.retries++;
          const delay = Math.pow(2, item.retries) * 100; // 200ms, 400ms, 800ms
          
          console.warn(
            `[DBQueue] 🔄 Retrying [${item.id}] after ${delay}ms ` +
            `(attempt ${item.retries}/${this.maxRetries})`
          );

          // Re-queue dengan delay
          await new Promise(resolve => setTimeout(resolve, delay));
          this.queue.unshift(item); // Insert đầu để retry ngay
          this.stats.totalRetried++;

        } else {
          // Quá nhiều lần retry, bỏ qua
          console.error(
            `[DBQueue] 💥 FAILED after ${this.maxRetries} retries [${item.id}]. ` +
            `Skipping to prevent blocking queue.`
          );
          this.stats.totalFailed++;
        }
      }

      // Add small delay giữa operations để avoid ngộp
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    this.isProcessing = false;
    console.log(
      `[DBQueue] ✨ Queue empty. Stats: ` +
      `Processed=${this.stats.totalProcessed}, ` +
      `Failed=${this.stats.totalFailed}, ` +
      `Retried=${this.stats.totalRetried}, ` +
      `AvgWait=${Math.round(this.stats.averageWaitTime)}ms`
    );
  }

  /**
   * Get queue statistics (dùng monitoring)
   */
  getStats() {
    return {
      ...this.stats,
      queueSize: this.queue.length,
      isProcessing: this.isProcessing,
      nextItemId: this.queue[0]?.id || null,
    };
  }

  /**
   * Get queue length (dùng debug)
   */
  getQueueLength(): number {
    return this.queue.length;
  }

  /**
   * Clear queue (dùng khi logout)
   */
  clear(): void {
    console.log(`[DBQueue] 🗑️ Clearing queue (size: ${this.queue.length})`);
    this.queue = [];
  }

  /**
   * Wait cho queue xong (dùng trước logout, app close)
   */
  async waitUntilEmpty(timeout: number = 10000): Promise<boolean> {
    const startTime = Date.now();

    while (this.isProcessing || this.queue.length > 0) {
      if (Date.now() - startTime > timeout) {
        console.warn(`[DBQueue] ⏱️ Wait timeout after ${timeout}ms, ${this.queue.length} items remaining`);
        return false;
      }

      await new Promise(resolve => setTimeout(resolve, 100));
    }

    console.log(`[DBQueue] ✅ Queue empty after ${Date.now() - startTime}ms`);
    return true;
  }
}

// ✅ Singleton instance - dùng globally
export const dbWriteQueue = new DatabaseWriteQueue();
