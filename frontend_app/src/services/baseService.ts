import axiosClient from '../api/axiosClient';

export class BaseService<T> {
    protected endpoint: string;

    constructor(endpoint: string) {
        this.endpoint = endpoint;
    }

    // Get List (Pagination, Search...)
    async getAll(params?: any): Promise<T[]> {
        const response = await axiosClient.get(this.endpoint, { params });
        return response.data?.data || response.data;
    }

    // Get One by ID
    async getById(id: string): Promise<T> {
        const response = await axiosClient.get(`${this.endpoint}/${id}`);
        return response.data?.data || response.data;
    }

    // Create
    async create(data: any): Promise<T> {
        const response = await axiosClient.post(this.endpoint, data);
        return response.data?.data || response.data;
    }

    // Update
    async update(id: string, data: any): Promise<T> {
        const response = await axiosClient.patch(`${this.endpoint}/${id}`, data);
        return response.data?.data || response.data;
    }

    // Delete
    async delete(id: string): Promise<any> {
        const response = await axiosClient.delete(`${this.endpoint}/${id}`);
        return response.data?.data || response.data;
    }
}
