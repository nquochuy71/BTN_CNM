import axios from "axios";

const VIETNAM_PROVINCES_API = "https://provinces.open-api.vn/api";

export interface Province {
  code: number;
  name: string;
}

export interface District {
  code: number;
  name: string;
}

export interface Ward {
  code: number;
  name: string;
}

class AddressService {
  async getProvinces(): Promise<Province[]> {
    const { data } = await axios.get(`${VIETNAM_PROVINCES_API}/p/`);
    return data;
  }

  async getDistrictsByProvince(provinceCode: number): Promise<District[]> {
    const { data } = await axios.get(
      `${VIETNAM_PROVINCES_API}/p/${provinceCode}?depth=2`,
    );
    return data.districts || [];
  }

  async getWardsByDistrict(districtCode: number): Promise<Ward[]> {
    const { data } = await axios.get(
      `${VIETNAM_PROVINCES_API}/d/${districtCode}?depth=2`,
    );
    return data.wards || [];
  }
}

export const addressService = new AddressService();
