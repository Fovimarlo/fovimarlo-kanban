import type { NextPageWithLayout } from "~/pages/_app";
import { getDashboardLayout } from "~/components/Dashboard";
import Popup from "~/components/Popup";
import CustomersView from "~/views/customers";

const CustomersPage: NextPageWithLayout = () => {
  return (
    <>
      <CustomersView />
      <Popup />
    </>
  );
};

CustomersPage.getLayout = (page) => getDashboardLayout(page);

export default CustomersPage;
