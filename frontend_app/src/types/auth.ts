/**
 * User info được decode từ JWT payload hoặc trả về từ login
 */
export interface User {
    _id?: string;
    username: string;
    fullname: string;
    firstName?: string;
    lastName?: string;
    avatar?: string;
    email?: string;
    phone?: string;
    role: 'USER' | 'ADMIN';
    gender?: 'MALE' | 'FEMALE' | 'OTHER';
}

/**
 * Request body gửi lên khi login
 */
export interface LoginRequest {
    phone: string;
    password: string;
}

/**
 * Request body gửi lên khi signup
 */
export interface SignUpRequest {
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
    password: string;
    confirmPassword: string;
}

/**
 * Response trả về từ authService.login() (đã unwrap)
 */
export interface LoginResponse {
    access_token: string;
    sessionId: string;
    payload: User;
    user: User; // backward compat
}

/**
 * Response trả về từ authService.signup()
 */
export interface SignupResponse {
    access_token: string;
    sessionId: string;
    payload: User;
    user: User;
}

/**
 * Response trả về từ authService.refreshToken()
 */
export interface RefreshResponse {
    access_token: string;
    payload: User;
}
