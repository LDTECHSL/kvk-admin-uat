import axios from "axios";
import { getEnv } from "@/env";

const { API_URL } = getEnv();
const DASHBOARD_API_URL = `${API_URL}gym/dashboard`;

const getToken = () => {
    const admin = localStorage.getItem("admin")
        ? JSON.parse(localStorage.getItem("admin") as string)
        : null;

    return admin ? admin.token : null;
};

export const getGymDashboard = async (from?: string, to?: string) => {
    const response = await axios.get(DASHBOARD_API_URL, {
        params: { from, to },
        headers: {
            Authorization: `Bearer ${getToken()}`,
        },
    });
    return response.data;
};
