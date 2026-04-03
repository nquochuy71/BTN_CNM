import { Types } from 'mongoose';

export interface FindAllResponse {
  items: {
    id: Types.ObjectId;
    name: string;
    mutualFriends: number;
    avatar: string;
    time: string;
  }[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
}
