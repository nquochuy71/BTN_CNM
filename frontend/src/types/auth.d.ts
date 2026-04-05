export interface LoginRequest {
  phone: string;
  password: string;
}

export interface LoginResponseData {
  access_token: string;
  sessionId: string;
  payload: {
    fullname: string;
    gender?: string;
    role?: string;
    username: string;
    _id: string;
    avatar?: string;
    email?: string;
    phone?: string;
    emailVerified?: boolean;
  };
}
