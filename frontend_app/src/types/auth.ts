export interface User {
    _id: string;
    username: string;
    fullname: string;
    gender: string;
    role: string;
}

export interface LoginResponse {
    access_token: string;
    refresh_token: string;
    payload: User;
}

export interface SignupResponse {
    access_token: string;
    refresh_token: string;
    payload: User;
}
