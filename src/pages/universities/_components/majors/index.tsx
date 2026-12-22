import { MajorsSchema } from 'src/app/api/Api';
import styles from './majors.module.scss';
import { CustomText } from 'src/components/common';
import { LoaderBlock } from 'src/components/loader';
import type { VerifiedProgramLink } from 'src/app/services/universities';

interface Props {
  majors: MajorsSchema[] | undefined;
  isLoading?: boolean;
  verifiedProgramLinks?: VerifiedProgramLink[];
}

export default function UniversityMajorSection({ majors, isLoading = false, verifiedProgramLinks = [] }: Props) {
  if (isLoading) {
    return <LoaderBlock minHeight={280} />;
  }
  const underGraduateMajors = majors?.filter(
    (major) => major.type === 'undergraduate'
  );

  const graduateMajors = majors?.filter((major) => major.type === 'graduate');
  const majorContent = (major: MajorsSchema) => {
    const link = verifiedProgramLinks.find(item => item.majorId === major.id && item.degreeLevel === major.type && /^https:\/\//.test(item.url));
    return link ? <a href={link.url} target="_blank" rel="noopener noreferrer" aria-label={`${major.name?.toString()} — official ${major.type} program`}>{major.name?.toString()} ↗</a> : major.name?.toString();
  };
  return (
    <div className={styles.majors}>
      <div className={styles.under}>
        <div className={styles.title}>
          <CustomText fontSize={20} fontWeight={500}>
            Undergraduate
          </CustomText>
        </div>
        <div className={styles.scrool}>
          <CustomText p={16} pb={0}>
            Here you can find the best Undergraduate majors for your specialty
          </CustomText>
          <div className={styles.content}>
            {underGraduateMajors?.map((major, index) => (
              <div key={major.id + index} className={styles.major}>
                {majorContent(major)}
              </div>
            ))}
          </div>
        </div>
      </div>
      {graduateMajors && graduateMajors.length > 0 && (
        <div className={styles.under}>
          <div className={styles.title}>
            <CustomText fontSize={20} fontWeight={500}>
              Graduate
            </CustomText>
          </div>
          <div className={styles.scrool}>
            <CustomText p={16} pb={0}>
              Here you can find the best Graduate majors for your specialty
            </CustomText>
            <div className={styles.content}>
              {graduateMajors?.map((major, index) => (
                <div key={major.id + index} className={styles.major}>
                  {majorContent(major)}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
