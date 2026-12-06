import { useContext } from "react";
import { AuthContext } from "./AuthContextCore";

export const useAuth = function () {
  return useContext(AuthContext);
};
