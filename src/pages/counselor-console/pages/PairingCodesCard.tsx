import { useState } from "react";
import {
  Alert,
  Button,
  Form,
  InputNumber,
  Popconfirm,
  Select,
  Tag,
  Typography,
  message,
} from "antd";
import { useCounselorConsole } from "../CounselorConsoleContext";
import {
  pairingError,
  useGetSchoolPairingCodesQuery,
  useCreateSchoolPairingCodeMutation,
  useDisableSchoolPairingCodeMutation,
} from "src/app/services/schoolPairingApi";
import { LoaderBlock } from 'src/components/loader';
import "./PairingCodesCard.scss";

export function PairingCodesCard({ orgId }: { orgId: string }) {
  const { branches } = useCounselorConsole();
  const {
    data = [],
    isLoading,
    isError,
    refetch,
  } = useGetSchoolPairingCodesQuery(orgId);
  const [create, { isLoading: creating }] =
    useCreateSchoolPairingCodeMutation();
  const [disable] = useDisableSchoolPairingCodeMutation();
  const [disabling, setDisabling] = useState<string | null>(null);
  const activeBranches = branches.filter(
    (branch) => branch.status === "active",
  );

  const createCode = async (values: {
    durationDays: number;
    branchId?: string;
  }) => {
    try {
      await create({ orgId, ...values }).unwrap();
      message.success("Pairing code created");
    } catch (error) {
      message.error(pairingError(error, "Could not create the pairing code."));
    }
  };

  const disableCode = async (id: string) => {
    setDisabling(id);
    try {
      await disable({ orgId, id }).unwrap();
      message.success(
        "Code disabled. Existing pairings keep their expiration dates.",
      );
    } catch (error) {
      message.error(pairingError(error, "Could not disable the code."));
    } finally {
      setDisabling(null);
    }
  };

  return (
    <section
      className="cc-settings-card cc-pairing"
      aria-label="Student pairing codes"
    >
      <h2 className="cc-settings-section-title">Student pairing codes</h2>
      <p>
        Create a code students can enter in Settings → School &amp; counselors.
        Each student is automatically unpaired after the selected duration,
        starting when they connect.
      </p>
      <Form
        key={orgId}
        layout="vertical"
        initialValues={{ durationDays: 1 }}
        onFinish={createCode}
        className="cc-pairing-form"
      >
        <Form.Item
          name="durationDays"
          label="Pairing duration (days)"
          rules={[
            {
              required: true,
              type: "integer",
              min: 1,
              max: 365,
              message: "Enter 1–365 whole days.",
            },
          ]}
        >
          <InputNumber min={1} max={365} precision={0} />
        </Form.Item>
        <Form.Item name="branchId" label="School branch">
          <Select
            allowClear
            placeholder="Default school branch"
            options={activeBranches.map((b) => ({
              value: b.id,
              label: b.name,
            }))}
          />
        </Form.Item>
        <Button htmlType="submit" type="primary" loading={creating}>
          Create code
        </Button>
      </Form>
      <p className="cc-pairing-help">
        1 day = 24 hours. A code can be shared with multiple students; each
        student can use it once. Disabling it stops new connections.
      </p>
      {isLoading ? (
        <LoaderBlock minHeight={100} size={40} />
      ) : isError ? (
        <Alert
          type="error"
          message="Could not load pairing codes"
          action={<Button onClick={() => refetch()}>Retry</Button>}
        />
      ) : data.length === 0 ? (
        <p>No pairing codes yet.</p>
      ) : (
        <ul className="cc-pairing-list">
          {data.map((code) => (
            <li key={code.id}>
              <div>
                <Typography.Text code copyable={{ text: code.code }}>
                  {code.code}
                </Typography.Text>
                <Tag>{code.disabledAt ? "Disabled" : "Active"}</Tag>
                <p>
                  {code.durationDays} {code.durationDays === 1 ? "day" : "days"}{" "}
                  per student ·{" "}
                  {branches.find((b) => b.id === code.branchId)?.name ??
                    "School branch"}{" "}
                  · {code.redemptionCount} redemptions
                </p>
              </div>
              {!code.disabledAt && (
                <Popconfirm
                  title="Disable this pairing code?"
                  description="Existing students stay paired until their expiration dates."
                  onConfirm={() => disableCode(code.id)}
                  okText="Disable"
                >
                  <Button
                    danger
                    loading={disabling === code.id}
                    disabled={!!disabling}
                  >
                    Disable
                  </Button>
                </Popconfirm>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
