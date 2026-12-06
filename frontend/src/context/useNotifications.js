import { useContext } from "react";
import { NotificationContext } from "./NotificationState";

export const useNotifications = function () {
  return useContext(NotificationContext);
};
