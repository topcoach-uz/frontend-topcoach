import { useState } from "react";
import { Alert, Button, Form, Input, Modal } from "antd";
import { useTranslation } from "react-i18next";
import {
  pairingError,
  usePreviewSchoolPairingCodeMutation,
  useRedeemSchoolPairingCodeMutation,
  type SchoolPairingPreview,
} from "src/app/services/schoolPairingApi";
import "./SchoolPairingForm.scss";
import { useStudentSchoolLabel } from "../useStudentSchoolLabel";

export default function SchoolPairingForm() {
  const schoolName = useStudentSchoolLabel();
  const { t } = useTranslation();
  const [form] = Form.useForm<{ code: string }>();
  const [preview, { isLoading: checking }] =
    usePreviewSchoolPairingCodeMutation();
  const [redeem, { isLoading: connecting }] =
    useRedeemSchoolPairingCodeMutation();
  const [pending, setPending] = useState<
    (SchoolPairingPreview & { code: string }) | null
  >(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const check = async ({ code }: { code: string }) => {
    setError("");
    setSuccess("");
    try {
      setPending({ ...(await preview(code).unwrap()), code });
    } catch (err) {
      setError(
        pairingError(
          err,
          t(
            "schoolPairing.failed",
            "Could not check the code. Please try again.",
          ),
        ),
      );
    }
  };
  const connect = async () => {
    if (!pending || connecting) return;
    setError("");
    try {
      const result = await redeem(pending.code).unwrap();
      setSuccess(
        t(
          "schoolPairing.connected",
          "Connected to {{school}} until {{date}}.",
          {
            school: schoolName(pending.schoolName),
            date: new Date(result.expiresAt).toLocaleString(),
          },
        ),
      );
      setPending(null);
      form.resetFields();
    } catch (err) {
      setError(
        pairingError(
          err,
          t(
            "schoolPairing.connectFailed",
            "Could not connect to the school. Please try again.",
          ),
        ),
      );
      setPending(null);
    }
  };

  return (
    <div className="school-pairing">
      <h2>{t("schoolPairing.title", "Connect to your school")}</h2>
      <p>
        {t(
          "schoolPairing.help",
          "Enter the pairing code your school shared with you.",
        )}
      </p>
      <Form form={form} layout="vertical" onFinish={check} requiredMark={false}>
        <Form.Item
          name="code"
          label={t("schoolPairing.code", "School pairing code")}
          normalize={(value: string) => value.trim().toUpperCase()}
          rules={[
            {
              required: true,
              message: t(
                "schoolPairing.required",
                "Enter your school pairing code.",
              ),
            },
            {
              pattern: /^TC-[A-F0-9]{16}$/,
              message: t(
                "schoolPairing.invalid",
                "Check the code and try again.",
              ),
            },
          ]}
        >
          <Input
            placeholder="TC-0123456789ABCDEF"
            autoComplete="off"
            spellCheck={false}
            maxLength={32}
            disabled={checking || connecting}
          />
        </Form.Item>
        <Button
          type="primary"
          htmlType="submit"
          loading={checking}
          disabled={connecting}
        >
          {t("schoolPairing.check", "Check code")}
        </Button>
      </Form>
      {error && (
        <Alert
          type="error"
          showIcon
          message={<span role="alert">{error}</span>}
        />
      )}
      {success && (
        <Alert
          type="success"
          showIcon
          message={<span role="status">{success}</span>}
        />
      )}
      <Modal
        open={!!pending}
        title={t("schoolPairing.confirmTitle", "Connect to this school?")}
        onOk={connect}
        onCancel={() => {
          if (!connecting) setPending(null);
        }}
        confirmLoading={connecting}
        cancelButtonProps={{ disabled: connecting }}
        closable={!connecting}
        maskClosable={!connecting}
        okText={t("schoolPairing.connect", "Connect to school")}
        cancelText={t("schoolPairing.cancel", "Cancel")}
      >
        {pending && (
          <>
            <p>
              <strong>{schoolName(pending.schoolName)}</strong> · {pending.branchName}
            </p>
            <p>
              {t(
                "schoolPairing.duration",
                "You will be paired for {{days}} day(s) from confirmation. Each day is 24 hours.",
                { days: pending.durationDays },
              )}
            </p>
            <p>
              {t(
                "schoolPairing.visibility",
                "Your school’s counselors can view your progress, programs, tasks and sessions while you are paired. You will be unpaired automatically when the time ends.",
              )}
            </p>
          </>
        )}
      </Modal>
    </div>
  );
}
