import { useState } from "react";
import { Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import "./communityIntroVideo.scss";

export function CommunityIntroVideo({
  className = "",
  preview = false,
}: {
  className?: string;
  preview?: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [posterSource, setPosterSource] = useState("maxresdefault");
  const { t } = useTranslation();
  return (
    <div className={`community-intro-video ${className}`.trim()}>
      {preview && !playing ? (
        <button
          className="community-intro-video__cover"
          type="button"
          onClick={() => setPlaying(true)}
          aria-label={t(
            "applicant.overviewNext.watchIntro",
            "Watch the introduction",
          )}
        >
          {!posterFailed && (
            <img
              src={`https://i.ytimg.com/vi/0ntdgdT3JCs/${posterSource}.jpg`}
              alt=""
              onLoad={(event) => {
                if (
                  posterSource === "maxresdefault" &&
                  event.currentTarget.naturalWidth < 640
                )
                  setPosterSource("hqdefault");
              }}
              onError={() => {
                if (posterSource === "maxresdefault")
                  setPosterSource("hqdefault");
                else setPosterFailed(true);
              }}
            />
          )}
          <span className="community-intro-video__play">
            <Play size={22} fill="currentColor" aria-hidden="true" />
          </span>
          <span className="community-intro-video__caption">
            {t("applicant.overviewNext.watchIntro", "Watch the introduction")}
          </span>
        </button>
      ) : (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/0ntdgdT3JCs?rel=0&modestbranding=1&playsinline=1${playing ? "&autoplay=1" : ""}`}
          title="Top Coach Community"
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      )}
    </div>
  );
}
