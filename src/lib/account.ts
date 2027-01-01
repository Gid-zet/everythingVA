import type {
  EmailHeader,
  SyncResponse,
  SyncUpdatedResponse,
} from "@/lib/types";
import { db } from "@/server/db";
import axios from "axios";
import { isRateLimited } from "./sync-run";
import { getValidToken } from "./token-refresh";
import { decryptSecret } from "@/server/security/crypto";

const API_BASE_URL = "https://api.aurinko.io/v1";

class Account {
  private token: string;
  private accountId: string;

  constructor(token: string, accountId?: string) {
    this.token = token;
    this.accountId = accountId || "";
  }

  /** Load an account by id with its decrypted token. */
  static async forId(accountId: string) {
    const row = await db.account.findUnique({ where: { id: accountId }, select: { id: true, token: true } });
    if (!row) throw new Error("Account not found");
    const token = decryptSecret(row.token);
    if (!token) throw new Error("TOKEN_EXPIRED");
    return new Account(token, row.id);
  }

  /** Ask the provider to prepare the last `daysWithin` days. Call again until `ready`. */
  async startSync(daysWithin: number): Promise<SyncResponse> {
    try {
      const response = await axios.post<SyncResponse>(
        `${API_BASE_URL}/email/sync`,
        {},
        {
          headers: { Authorization: `Bearer ${this.token}` },
          params: {
            daysWithin,
            bodyType: "html",
          },
        },
      );
      return response.data;
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status === 401 || (status === 403 && !isRateLimited(error))) throw new Error("TOKEN_EXPIRED");
      throw error;
    }
  }

  async getUpdatedEmails({
    deltaToken,
    pageToken,
  }: {
    deltaToken?: string;
    pageToken?: string;
  }): Promise<SyncUpdatedResponse> {
    // console.log('getUpdatedEmails', { deltaToken, pageToken });
    let params: Record<string, string> = {};
    if (deltaToken) {
      params.deltaToken = deltaToken;
    }
    if (pageToken) {
      params.pageToken = pageToken;
    }

    try {
      // Try to get a valid token if we have an accountId
      let tokenToUse = this.token;
      if (this.accountId) {
        const validToken = await getValidToken(this.accountId);
        if (validToken) {
          tokenToUse = validToken;
          this.token = validToken; // Update the instance token
        }
      }

      const response = await axios.get<SyncUpdatedResponse>(
        `${API_BASE_URL}/email/sync/updated`,
        {
          params,
          headers: { Authorization: `Bearer ${tokenToUse}` },
        },
      );
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        // Token is expired or invalid
        throw new Error("TOKEN_EXPIRED");
      }
      throw error;
    }
  }

  async sendEmail({
    from,
    subject,
    body,
    inReplyTo,
    references,
    threadId,
    to,
    cc,
    bcc,
    replyTo,
    attachments,
  }: {
    from: EmailAddress;
    subject: string;
    body: string;
    inReplyTo?: string;
    references?: string;
    threadId?: string;
    to: EmailAddress[];
    cc?: EmailAddress[];
    bcc?: EmailAddress[];
    replyTo?: EmailAddress;
    attachments?: Array<{
      id: string;
      name: string;
      size: number;
      type: string;
      content: string; // base64 encoded content
    }>;
  }) {
    try {
      const requestBody: any = {
        from,
        subject,
        body,
        inReplyTo,
        references,
        threadId,
        to,
        cc,
        bcc,
        replyTo: [replyTo],
      };

      // Add attachments if provided
      if (attachments && attachments.length > 0) {
        requestBody.attachments = attachments.map((attachment) => {
          // Ensure content is clean base64 (remove data URI prefix if present)
          let content = attachment.content.trim();
          if (content.includes(',')) {
            // Remove data URI prefix (e.g., "data:image/png;base64,")
            content = content.split(',')[1] || content;
          }
          
          // Validate that content is not empty
          if (!content || content.length === 0) {
            throw new Error(`Attachment ${attachment.name} has empty content`);
          }
          
          // Validate base64 format (basic check)
          const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
          if (!base64Regex.test(content)) {
            throw new Error(`Attachment ${attachment.name} has invalid base64 content`);
          }
          
          // Determine content type with fallback
          let contentType = attachment.type || 'application/octet-stream';
          if (!contentType || contentType.trim() === '') {
            // Try to infer from file extension
            const extension = attachment.name.split('.').pop()?.toLowerCase();
            const mimeTypes: Record<string, string> = {
              'pdf': 'application/pdf',
              'jpg': 'image/jpeg',
              'jpeg': 'image/jpeg',
              'png': 'image/png',
              'gif': 'image/gif',
              'txt': 'text/plain',
              'doc': 'application/msword',
              'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'xls': 'application/vnd.ms-excel',
              'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            };
            contentType = mimeTypes[extension || ''] || 'application/octet-stream';
          }
          
          return {
            name: attachment.name,
            mimeType: contentType,
            content: content,
          };
        });
      }

      const response = await axios.post(
        `${API_BASE_URL}/email/messages`,
        requestBody,
        {
          params: {
            returnIds: true,
          },
          headers: { 
            Authorization: `Bearer ${this.token}`,
            'Content-Type': 'application/json',
          },
        },
      );

      console.log("sendmail", response.data);
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const errorDetails = {
          status: error.response?.status,
          statusText: error.response?.statusText,
          data: error.response?.data,
          message: error.message,
        };
        console.error(
          "Error sending email:",
          JSON.stringify(errorDetails, null, 2),
        );
        
        // Create a more descriptive error message
        const errorMessage = error.response?.data?.message || 
                           error.response?.data?.error || 
                           `Request failed with status code ${error.response?.status}`;
        
        const enhancedError = new Error(errorMessage);
        (enhancedError as any).status = error.response?.status;
        (enhancedError as any).responseData = error.response?.data;
        throw enhancedError;
      } else {
        console.error("Error sending email:", error);
      }
      throw error;
    }
  }

  async getWebhooks() {
    type Response = {
      records: {
        id: number;
        resource: string;
        notificationUrl: string;
        active: boolean;
        failSince: string;
        failDescription: string;
      }[];
      totalSize: number;
      offset: number;
      done: boolean;
    };
    const res = await axios.get<Response>(`${API_BASE_URL}/subscriptions`, {
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
    });
    return res.data;
  }

  async createWebhook(resource: string, notificationUrl: string) {
    const res = await axios.post(
      `${API_BASE_URL}/subscriptions`,
      {
        resource,
        notificationUrl,
      },
      {
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
      },
    );
    return res.data;
  }

  async deleteWebhook(subscriptionId: string) {
    const res = await axios.delete(
      `${API_BASE_URL}/subscriptions/${subscriptionId}`,
      {
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
      },
    );
    return res.data;
  }
}
type EmailAddress = {
  name: string;
  address: string;
};

export default Account;
