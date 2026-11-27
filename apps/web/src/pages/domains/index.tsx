import type { NextPageWithLayout } from "~/pages/_app";
import { getDashboardLayout } from "~/components/Dashboard";
import Popup from "~/components/Popup";
import DomainsView from "~/views/domains";

const DomainsPage: NextPageWithLayout = () => {
  return (
    <>
      <DomainsView />
      <Popup />
    </>
  );
};

DomainsPage.getLayout = (page) => getDashboardLayout(page);

export default DomainsPage;
